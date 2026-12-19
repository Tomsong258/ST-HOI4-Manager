/**
 * ST-HOI4-Manager - Unified API client
 * Supports:
 *   1. st_current (reuse SillyTavern's active API via generateRaw)
 *   2. openai (OpenAI-compatible /v1/chat/completions, incl. Google Playground/AI Studio reverse proxies)
 *   3. gemini (Google Gemini native generateContent, incl. reverse proxies)
 *
 * Proxy hardening:
 *   - Sends both ?key=... and x-goog-api-key / Authorization Bearer headers where appropriate
 *   - Handles standard JSON AND SSE (text/event-stream) responses (OpenAI delta & Gemini candidates)
 *   - Handles array-form message.content parts and strips <think>/<thought> blocks
 *   - Auto-retries HTTP 400 when proxies reject response_format / responseMimeType / thinkingConfig
 *   - Surfaces clear error messages for HTTP 200 wrapped errors, SAFETY blocks, and MAX_TOKENS
 */

import { getSTContext } from './state.js';

function normalizeBaseUrl(url) {
    return String(url || '').trim().replace(/\/+$/, '');
}

function buildOpenAIEndpoint(baseUrl, path) {
    const clean = normalizeBaseUrl(baseUrl);
    if (!clean) throw new Error('请先填写 OpenAI 兼容 API 地址');
    if (path === '/models' && clean.endsWith('/chat/completions')) {
        return clean.replace(/\/chat\/completions$/, '/models');
    }
    if (path === '/chat/completions' && clean.endsWith('/chat/completions')) {
        return clean;
    }
    if (clean.endsWith('/v1') || /\/v\d+(?:beta)?$/i.test(clean)) {
        return `${clean}${path}`;
    }
    return `${clean}/v1${path}`;
}

function buildGeminiBase(baseUrl) {
    const clean = normalizeBaseUrl(baseUrl) || 'https://generativelanguage.googleapis.com';
    // Only strip trailing /v1beta, /v1, or /v1beta/models... so custom prefixes like /gemini or /api are preserved
    return clean
        .replace(/\/v1(?:beta|alpha)?\/models.*$/i, '')
        .replace(/\/v1(?:beta|alpha)?$/i, '')
        .replace(/\/+$/, '');
}

function buildGeminiHeaders(apiKey) {
    const headers = { 'Content-Type': 'application/json' };
    const key = String(apiKey || '').trim();
    if (key) {
        headers['x-goog-api-key'] = key;
        headers.Authorization = `Bearer ${key}`;
    }
    return headers;
}

function stripThinkingTags(text) {
    return String(text || '')
        .replace(/<think>[\s\S]*?<\/think>/gi, '')
        .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
        .trim();
}

function extractTextContent(content) {
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
        return content
            .filter((part) => part && !part.thought && (typeof part === 'string' || typeof part.text === 'string'))
            .map((part) => (typeof part === 'string' ? part : part.text))
            .join('\n');
    }
    return '';
}

function parseSseChunks(rawText) {
    const lines = String(rawText || '').split(/\r?\n/);
    const chunks = [];
    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
            chunks.push(JSON.parse(payload));
        } catch {
            // ignore non-JSON SSE keepalives
        }
    }
    return chunks;
}

function parseOpenAIResponse(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) throw new Error('接口返回内容为空');

    // Case 1: SSE stream returned even though stream: false was sent
    if (trimmed.startsWith('data:') || /\ndata:\s*\{/.test(trimmed)) {
        const chunks = parseSseChunks(trimmed);
        if (!chunks.length) throw new Error(`未能解析流式 SSE 返回：${trimmed.slice(0, 220)}`);
        let out = '';
        for (const ch of chunks) {
            if (ch?.error?.message) throw new Error(`代理接口返回错误：${ch.error.message}`);
            const choice = ch?.choices?.[0];
            if (choice?.delta?.content) out += extractTextContent(choice.delta.content);
            else if (choice?.message?.content) out += extractTextContent(choice.message.content);
            else if (ch?.candidates?.[0]?.content?.parts) {
                out += ch.candidates[0].content.parts
                    .filter((p) => !p.thought && typeof p.text === 'string')
                    .map((p) => p.text)
                    .join('');
            }
        }
        const cleaned = stripThinkingTags(out);
        if (!cleaned) throw new Error('流式响应未包含有效正文（可能仅返回了思考内容或被截断）');
        return cleaned;
    }

    // Case 2: Standard JSON (also gracefully accepts Gemini-native JSON wrapped by a proxy)
    let data;
    try {
        data = JSON.parse(trimmed);
    } catch (err) {
        throw new Error(`接口返回非 JSON 内容：${trimmed.slice(0, 240)}`);
    }
    if (data?.error?.message) {
        throw new Error(`接口返回错误：${data.error.message}`);
    }
    if (Array.isArray(data?.candidates)) {
        return extractGeminiText(data);
    }
    const content = extractTextContent(data?.choices?.[0]?.message?.content);
    const cleaned = stripThinkingTags(content);
    if (!cleaned) {
        const finish = data?.choices?.[0]?.finish_reason;
        throw new Error(`OpenAI 接口未返回有效文本${finish ? `（finish_reason: ${finish}）` : ''}`);
    }
    return cleaned;
}

function extractGeminiText(data) {
    if (data?.error?.message) {
        throw new Error(`Gemini 接口返回错误：${data.error.message}`);
    }
    const blockReason = data?.promptFeedback?.blockReason;
    if (blockReason) {
        throw new Error(`Gemini 请求被安全策略拦截（blockReason: ${blockReason}）`);
    }
    const cand = data?.candidates?.[0];
    const parts = cand?.content?.parts || [];
    const text = parts
        .filter((p) => !p.thought && typeof p.text === 'string')
        .map((p) => p.text)
        .join('\n')
        .trim();
    const cleaned = stripThinkingTags(text);
    if (!cleaned) {
        const finish = cand?.finishReason || 'UNKNOWN';
        throw new Error(`Gemini 接口未返回有效文本（finishReason: ${finish}）`);
    }
    return cleaned;
}

function parseGeminiResponse(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) throw new Error('Gemini 接口返回为空');
    if (trimmed.startsWith('data:') || /\ndata:\s*\{/.test(trimmed)) {
        const chunks = parseSseChunks(trimmed);
        if (!chunks.length) throw new Error(`未能解析 Gemini SSE 流式返回：${trimmed.slice(0, 220)}`);
        let out = '';
        for (const ch of chunks) {
            if (ch?.error?.message) throw new Error(`Gemini 接口错误：${ch.error.message}`);
            const parts = ch?.candidates?.[0]?.content?.parts || [];
            out += parts
                .filter((p) => !p.thought && typeof p.text === 'string')
                .map((p) => p.text)
                .join('');
        }
        const cleaned = stripThinkingTags(out);
        if (!cleaned) throw new Error('Gemini 流式响应未包含有效正文');
        return cleaned;
    }
    let data;
    try {
        data = JSON.parse(trimmed);
    } catch {
        throw new Error(`Gemini 接口返回非 JSON 内容：${trimmed.slice(0, 240)}`);
    }
    return extractGeminiText(data);
}

async function fetchWithTimeout(url, options, timeoutSeconds = 90) {
    const controller = new AbortController();
    const ms = Math.max(10, Number(timeoutSeconds) || 90) * 1000;
    const timer = setTimeout(() => controller.abort(), ms);
    try {
        const res = await fetch(url, { ...options, signal: controller.signal });
        return res;
    } catch (err) {
        if (err?.name === 'AbortError') {
            throw new Error(`请求超时（超过 ${Math.round(ms / 1000)} 秒）`);
        }
        throw err;
    } finally {
        clearTimeout(timer);
    }
}

export async function callLLM({ apiConfig, systemPrompt, userPrompt, expectJson = true }) {
    const mode = apiConfig?.mode || 'st_current';
    const timeoutSeconds = Number(apiConfig?.timeoutSeconds) || 90;

    if (mode === 'st_current') {
        const ctx = getSTContext();
        if (!ctx) throw new Error('未检测到 SillyTavern 上下文，请切换到自定义 OpenAI / Gemini 接口。');
        const fullPrompt = systemPrompt ? `${systemPrompt}\n\n${userPrompt}` : userPrompt;
        if (typeof ctx.generateRaw === 'function') {
            const text = await ctx.generateRaw({ prompt: fullPrompt, systemPrompt: systemPrompt || undefined });
            if (!text) throw new Error('酒馆 API 返回为空');
            return stripThinkingTags(String(text));
        }
        if (typeof ctx.generateQuietPrompt === 'function') {
            const text = await ctx.generateQuietPrompt(fullPrompt, false, false);
            if (!text) throw new Error('酒馆 API 返回为空');
            return stripThinkingTags(String(text));
        }
        throw new Error('当前酒馆版本未暴露 generateRaw / generateQuietPrompt，请改用自定义 OpenAI 或 Gemini 接口。');
    }

    if (mode === 'openai') {
        const url = buildOpenAIEndpoint(apiConfig.baseUrl, '/chat/completions');
        const model = String(apiConfig.model || '').trim();
        if (!model) throw new Error('请先填写或拉取模型名称');

        const messages = [];
        if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
        messages.push({ role: 'user', content: userPrompt });

        const body = {
            model,
            messages,
            temperature: 0.4,
            stream: false,
        };
        if (apiConfig.reasoningLevel && apiConfig.reasoningLevel !== 'off') {
            body.reasoning_effort = apiConfig.reasoningLevel;
        }
        if (expectJson) {
            body.response_format = { type: 'json_object' };
        }

        const headers = { 'Content-Type': 'application/json' };
        if (apiConfig.apiKey) headers.Authorization = `Bearer ${apiConfig.apiKey.trim()}`;

        const send = async (payload) => {
            const r = await fetchWithTimeout(url, { method: 'POST', headers, body: JSON.stringify(payload) }, timeoutSeconds);
            return { res: r, text: await r.text() };
        };

        let { res, text } = await send(body);
        if (!res.ok && res.status === 400) {
            let retried = false;
            if (body.response_format && /response_format|json_object/i.test(text)) {
                delete body.response_format;
                retried = true;
            }
            if (body.reasoning_effort && /reasoning/i.test(text)) {
                delete body.reasoning_effort;
                retried = true;
            }
            if (retried) {
                ({ res, text } = await send(body));
            }
        }
        if (!res.ok) {
            throw new Error(`OpenAI 接口错误 (${res.status})：${text.slice(0, 300)}`);
        }
        return parseOpenAIResponse(text);
    }

    if (mode === 'gemini') {
        const base = buildGeminiBase(apiConfig.baseUrl);
        const isOfficial = /generativelanguage\.googleapis\.com/i.test(base);
        const model = String(apiConfig.model || 'gemini-2.5-flash').trim().replace(/^models\//, '');
        const key = String(apiConfig.apiKey || '').trim();
        if (isOfficial && !key) throw new Error('请先填写 Gemini API Key');

        const query = key ? `?key=${encodeURIComponent(key)}` : '';
        const url = `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent${query}`;
        const generationConfig = { temperature: 0.4 };
        if (expectJson) generationConfig.responseMimeType = 'application/json';
        if (apiConfig.reasoningLevel && apiConfig.reasoningLevel !== 'off') {
            const budgetMap = { low: 1024, medium: 4096, high: 8192 };
            generationConfig.thinkingConfig = {
                thinkingBudget: budgetMap[apiConfig.reasoningLevel] || 2048,
            };
        }

        const body = {
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig,
        };
        if (systemPrompt) {
            body.systemInstruction = { parts: [{ text: systemPrompt }] };
        }

        const headers = buildGeminiHeaders(key);
        const send = async (payload) => {
            const r = await fetchWithTimeout(url, { method: 'POST', headers, body: JSON.stringify(payload) }, timeoutSeconds);
            return { res: r, text: await r.text() };
        };

        let { res, text } = await send(body);
        if (!res.ok && res.status === 400) {
            let retried = false;
            if (generationConfig.thinkingConfig && /thinking/i.test(text)) {
                delete generationConfig.thinkingConfig;
                retried = true;
            }
            if (generationConfig.responseMimeType && /responseMimeType|mime|json/i.test(text)) {
                delete generationConfig.responseMimeType;
                retried = true;
            }
            if (retried) {
                ({ res, text } = await send(body));
            }
        }
        if (!res.ok) {
            throw new Error(`Gemini 接口错误 (${res.status})：${text.slice(0, 300)}`);
        }
        return parseGeminiResponse(text);
    }

    throw new Error(`不支持的 API 模式：${mode}`);
}

export async function fetchModels(apiConfig) {
    const mode = apiConfig?.mode || 'st_current';
    const timeoutSeconds = Math.min(30, Number(apiConfig?.timeoutSeconds) || 30);

    if (mode === 'st_current') {
        throw new Error('当前为“复用酒馆 API”模式，无需手动拉取模型列表。');
    }

    if (mode === 'openai') {
        const url = buildOpenAIEndpoint(apiConfig.baseUrl, '/models');
        const headers = {};
        if (apiConfig.apiKey) headers.Authorization = `Bearer ${apiConfig.apiKey.trim()}`;
        const res = await fetchWithTimeout(url, { method: 'GET', headers }, timeoutSeconds);
        const text = await res.text();
        if (!res.ok) throw new Error(`拉取模型失败 (${res.status})：${text.slice(0, 200)}`);
        const data = JSON.parse(text);
        const list = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : (Array.isArray(data?.models) ? data.models : []));
        return list.map((m) => String(m.id || m.name || '').replace(/^models\//, '')).filter(Boolean).sort();
    }

    if (mode === 'gemini') {
        const base = buildGeminiBase(apiConfig.baseUrl);
        const isOfficial = /generativelanguage\.googleapis\.com/i.test(base);
        const key = String(apiConfig.apiKey || '').trim();
        if (isOfficial && !key) throw new Error('请先填写 Gemini API Key');
        const query = key ? `?key=${encodeURIComponent(key)}` : '';
        const url = `${base}/v1beta/models${query}`;
        const res = await fetchWithTimeout(url, { method: 'GET', headers: buildGeminiHeaders(key) }, timeoutSeconds);
        const text = await res.text();
        if (!res.ok) throw new Error(`拉取 Gemini 模型失败 (${res.status})：${text.slice(0, 200)}`);
        const data = JSON.parse(text);
        // Accept both Gemini native { models: [...] } and OpenAI-style { data: [...] }
        if (Array.isArray(data?.models)) {
            return data.models
                .filter((m) => !Array.isArray(m.supportedGenerationMethods) || m.supportedGenerationMethods.includes('generateContent'))
                .map((m) => String(m.name || '').replace(/^models\//, ''))
                .filter(Boolean)
                .sort();
        }
        const list = Array.isArray(data?.data) ? data.data : [];
        return list.map((m) => String(m.id || m.name || '').replace(/^models\//, '')).filter(Boolean).sort();
    }

    throw new Error(`不支持的模式：${mode}`);
}

export async function testConnection(apiConfig) {
    const start = Date.now();
    const reply = await callLLM({
        apiConfig: { ...apiConfig, timeoutSeconds: Math.min(45, Number(apiConfig?.timeoutSeconds) || 45) },
        systemPrompt: '你是一个连通性测试助手。',
        userPrompt: '请只回复 OK',
        expectJson: false,
    });
    const elapsed = Date.now() - start;
    return { ok: true, elapsedMs: elapsed, sample: reply.slice(0, 80) };
}

/**
 * Robustly extract a JSON object from LLM text output
 * (strips <think>/<thought> blocks, handles ```json fences and prose).
 */
export function parseJsonFromLLM(rawText) {
    const text = stripThinkingTags(rawText);
    if (!text) throw new Error('AI 返回内容为空');

    // Direct parse
    try {
        return JSON.parse(text);
    } catch {
        // continue
    }

    // Fenced block
    const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) {
        try {
            return JSON.parse(fence[1].trim());
        } catch {
            // continue
        }
    }

    // Outer braces
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start !== -1 && end > start) {
        const candidate = text.slice(start, end + 1);
        try {
            return JSON.parse(candidate);
        } catch (err) {
            throw new Error(`JSON 解析失败：${err.message}\n原文片段：${candidate.slice(0, 220)}`);
        }
    }

    throw new Error(`未在 AI 返回中找到有效 JSON。\n原文片段：${text.slice(0, 220)}`);
}
