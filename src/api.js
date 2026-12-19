/**
 * ST-HOI4-Manager - Unified API client
 * Supports:
 *   1. st_current (reuse SillyTavern's active API via generateRaw)
 *   2. openai (OpenAI-compatible /v1/chat/completions)
 *   3. gemini (Google Gemini native generateContent)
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
    if (clean.endsWith('/v1') || /\/v\d+$/.test(clean)) {
        return `${clean}${path}`;
    }
    return `${clean}/v1${path}`;
}

function buildGeminiBase(baseUrl) {
    const clean = normalizeBaseUrl(baseUrl) || 'https://generativelanguage.googleapis.com';
    return clean.replace(/\/v1beta.*$/, '').replace(/\/v1.*$/, '');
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
            return String(text);
        }
        if (typeof ctx.generateQuietPrompt === 'function') {
            const text = await ctx.generateQuietPrompt(fullPrompt, false, false);
            if (!text) throw new Error('酒馆 API 返回为空');
            return String(text);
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
        };
        if (apiConfig.reasoningLevel && apiConfig.reasoningLevel !== 'off') {
            body.reasoning_effort = apiConfig.reasoningLevel;
        }
        if (expectJson) {
            body.response_format = { type: 'json_object' };
        }

        const headers = { 'Content-Type': 'application/json' };
        if (apiConfig.apiKey) headers.Authorization = `Bearer ${apiConfig.apiKey.trim()}`;

        const res = await fetchWithTimeout(url, { method: 'POST', headers, body: JSON.stringify(body) }, timeoutSeconds);
        const text = await res.text();
        if (!res.ok) {
            // Retry once without response_format if provider rejects json_object
            if (expectJson && res.status === 400 && /response_format/i.test(text)) {
                delete body.response_format;
                const retry = await fetchWithTimeout(url, { method: 'POST', headers, body: JSON.stringify(body) }, timeoutSeconds);
                const retryText = await retry.text();
                if (!retry.ok) throw new Error(`OpenAI 接口错误 (${retry.status})：${retryText.slice(0, 300)}`);
                const retryJson = JSON.parse(retryText);
                return retryJson?.choices?.[0]?.message?.content || '';
            }
            throw new Error(`OpenAI 接口错误 (${res.status})：${text.slice(0, 300)}`);
        }
        const data = JSON.parse(text);
        const content = data?.choices?.[0]?.message?.content;
        if (!content) throw new Error('OpenAI 接口未返回有效文本');
        return String(content);
    }

    if (mode === 'gemini') {
        const base = buildGeminiBase(apiConfig.baseUrl);
        const model = String(apiConfig.model || 'gemini-2.5-flash').trim().replace(/^models\//, '');
        const key = String(apiConfig.apiKey || '').trim();
        if (!key) throw new Error('请先填写 Gemini API Key');

        const url = `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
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

        const res = await fetchWithTimeout(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        }, timeoutSeconds);

        const text = await res.text();
        if (!res.ok) {
            // Retry without thinkingConfig if older Gemini model rejects it
            if (generationConfig.thinkingConfig && res.status === 400 && /thinking/i.test(text)) {
                delete generationConfig.thinkingConfig;
                const retry = await fetchWithTimeout(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body),
                }, timeoutSeconds);
                const retryText = await retry.text();
                if (!retry.ok) throw new Error(`Gemini 接口错误 (${retry.status})：${retryText.slice(0, 300)}`);
                return extractGeminiText(JSON.parse(retryText));
            }
            throw new Error(`Gemini 接口错误 (${res.status})：${text.slice(0, 300)}`);
        }
        return extractGeminiText(JSON.parse(text));
    }

    throw new Error(`不支持的 API 模式：${mode}`);
}

function extractGeminiText(data) {
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts
        .filter((p) => !p.thought && typeof p.text === 'string')
        .map((p) => p.text)
        .join('\n')
        .trim();
    if (!text) throw new Error('Gemini 接口未返回有效文本');
    return text;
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
        const list = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
        return list.map((m) => m.id || m.name).filter(Boolean).sort();
    }

    if (mode === 'gemini') {
        const base = buildGeminiBase(apiConfig.baseUrl);
        const key = String(apiConfig.apiKey || '').trim();
        if (!key) throw new Error('请先填写 Gemini API Key');
        const url = `${base}/v1beta/models?key=${encodeURIComponent(key)}`;
        const res = await fetchWithTimeout(url, { method: 'GET' }, timeoutSeconds);
        const text = await res.text();
        if (!res.ok) throw new Error(`拉取 Gemini 模型失败 (${res.status})：${text.slice(0, 200)}`);
        const data = JSON.parse(text);
        return (data?.models || [])
            .filter((m) => !Array.isArray(m.supportedGenerationMethods) || m.supportedGenerationMethods.includes('generateContent'))
            .map((m) => String(m.name || '').replace(/^models\//, ''))
            .filter(Boolean)
            .sort();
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
 * Robustly extract a JSON object from LLM text output (handles ```json fences and prose).
 */
export function parseJsonFromLLM(rawText) {
    const text = String(rawText || '').trim();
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
