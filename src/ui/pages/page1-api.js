/**
 * Page 1: API Interface Configuration
 */

import { fetchModels, testConnection } from '../../api.js';
import { escapeHtml, showToast } from '../../utils/dom.js';

export function renderPage1Api(container, app) {
    const api = app.globalSettings.api;
    const isCustom = api.mode !== 'st_current';
    const models = Array.isArray(api.cachedModels) ? api.cachedModels : [];

    container.innerHTML = `
        <div class="hoi4m-page-head">
            <h2><i class="fa-solid fa-plug"></i> API 接口配置</h2>
            <p class="hoi4m-muted">默认复用 SillyTavern 当前连接的 API；也可单独配置 OpenAI 兼容或 Google Gemini 原生接口专门负责“填表与算账”。配置保存在全局，仅存本机浏览器，不会写入聊天世界书或 Git。</p>
        </div>

        <div class="hoi4m-card">
            <div class="hoi4m-grid-2">
                <div class="hoi4m-field hoi4m-span-2">
                    <label>接口协议模式</label>
                    <div class="hoi4m-radio-cards">
                        <label class="hoi4m-radio-card ${api.mode === 'st_current' ? 'is-active' : ''}">
                            <input type="radio" name="hoi4m-api-mode" value="st_current" ${api.mode === 'st_current' ? 'checked' : ''} />
                            <strong>复用酒馆当前 API（默认）</strong>
                            <span>无需填写 Key，直接使用酒馆主连接</span>
                        </label>
                        <label class="hoi4m-radio-card ${api.mode === 'openai' ? 'is-active' : ''}">
                            <input type="radio" name="hoi4m-api-mode" value="openai" ${api.mode === 'openai' ? 'checked' : ''} />
                            <strong>OpenAI 兼容格式</strong>
                            <span>支持 /v1/chat/completions 中转站/反代/DeepSeek</span>
                        </label>
                        <label class="hoi4m-radio-card ${api.mode === 'gemini' ? 'is-active' : ''}">
                            <input type="radio" name="hoi4m-api-mode" value="gemini" ${api.mode === 'gemini' ? 'checked' : ''} />
                            <strong>Google Gemini 原生</strong>
                            <span>直连 generateContent 接口，支持原生思考预算</span>
                        </label>
                    </div>
                </div>

                ${isCustom ? `
                <div class="hoi4m-field hoi4m-span-2">
                    <label>API 地址 (Base URL)</label>
                    <input type="text" class="hoi4m-input" id="hoi4m-api-url" value="${escapeHtml(api.baseUrl)}" placeholder="${api.mode === 'gemini' ? '默认 https://generativelanguage.googleapis.com（反代可自定义）' : '例如 https://api.openai.com/v1 或中转站地址'}" />
                </div>

                <div class="hoi4m-field hoi4m-span-2">
                    <label>API Key / 接口密钥</label>
                    <div class="hoi4m-inline-group">
                        <input type="password" class="hoi4m-input" id="hoi4m-api-key" value="${escapeHtml(api.apiKey)}" placeholder="sk-... 或 AIza..." />
                        <button type="button" class="hoi4m-btn hoi4m-btn-secondary" id="hoi4m-toggle-key">显示/隐藏</button>
                    </div>
                </div>

                <div class="hoi4m-field hoi4m-span-2">
                    <label>模型名称（可从下拉框直接选择，也可手动输入）</label>
                    <div class="hoi4m-inline-group">
                        <input type="text" class="hoi4m-input hoi4m-flex-1" id="hoi4m-api-model" value="${escapeHtml(api.model)}" placeholder="${api.mode === 'gemini' ? 'gemini-2.5-flash / gemini-2.5-pro' : 'gpt-4o-mini / gemini-2.5-pro ...'}" />
                        <button type="button" class="hoi4m-btn hoi4m-btn-secondary" id="hoi4m-fetch-models">
                            <i class="fa-solid fa-rotate"></i> 拉取模型列表
                        </button>
                    </div>
                    ${models.length ? `
                    <div class="hoi4m-inline-group" style="margin-top:6px;">
                        <select class="hoi4m-select hoi4m-flex-1" id="hoi4m-api-model-select">
                            <option value="">— 从已拉取的 ${models.length} 个模型中选择 —</option>
                            ${models.map((m) => `<option value="${escapeHtml(m)}" ${m === api.model ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('')}
                        </select>
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-clear-models" title="清空已缓存模型">清空</button>
                    </div>
                    ` : ''}
                </div>
                ` : ''}

                <div class="hoi4m-field">
                    <label>思考强度（Reasoning / Thinking）</label>
                    <select class="hoi4m-select" id="hoi4m-api-reasoning">
                        <option value="off" ${api.reasoningLevel === 'off' ? 'selected' : ''}>关闭（默认，速度最快）</option>
                        <option value="low" ${api.reasoningLevel === 'low' ? 'selected' : ''}>Low（轻度思考）</option>
                        <option value="medium" ${api.reasoningLevel === 'medium' ? 'selected' : ''}>Medium（均衡推理）</option>
                        <option value="high" ${api.reasoningLevel === 'high' ? 'selected' : ''}>High（深度推演，耗时更长）</option>
                    </select>
                </div>

                <div class="hoi4m-field">
                    <label>请求超时秒数</label>
                    <input type="number" class="hoi4m-input" id="hoi4m-api-timeout" min="15" max="600" value="${escapeHtml(api.timeoutSeconds)}" />
                </div>
            </div>

            <div class="hoi4m-action-bar">
                <button type="button" class="hoi4m-btn hoi4m-btn-primary" id="hoi4m-api-save">
                    <i class="fa-solid fa-floppy-disk"></i> 保存接口配置
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-accent" id="hoi4m-api-test">
                    <i class="fa-solid fa-bolt"></i> 测试连接
                </button>
                <span id="hoi4m-api-status" class="hoi4m-status-text"></span>
            </div>
        </div>
    `;

    const saveInputsToConfig = () => {
        const modeEl = container.querySelector('input[name="hoi4m-api-mode"]:checked');
        if (modeEl) api.mode = modeEl.value;
        const urlEl = container.querySelector('#hoi4m-api-url');
        const keyEl = container.querySelector('#hoi4m-api-key');
        const modelEl = container.querySelector('#hoi4m-api-model');
        if (urlEl) api.baseUrl = urlEl.value.trim();
        if (keyEl) api.apiKey = keyEl.value.trim();
        if (modelEl) api.model = modelEl.value.trim();
        api.reasoningLevel = container.querySelector('#hoi4m-api-reasoning').value;
        api.timeoutSeconds = Math.max(15, Number(container.querySelector('#hoi4m-api-timeout').value) || 90);
        app.saveGlobal();
    };

    container.querySelectorAll('input[name="hoi4m-api-mode"]').forEach((r) => {
        r.addEventListener('change', () => {
            saveInputsToConfig();
            renderPage1Api(container, app);
        });
    });

    container.querySelector('#hoi4m-toggle-key')?.addEventListener('click', () => {
        const inp = container.querySelector('#hoi4m-api-key');
        inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    container.querySelector('#hoi4m-api-model-select')?.addEventListener('change', (e) => {
        const picked = e.target.value;
        if (!picked) return;
        const modelEl = container.querySelector('#hoi4m-api-model');
        if (modelEl) modelEl.value = picked;
        api.model = picked;
        app.saveGlobal();
        showToast(`已选择模型：${picked}`, 'info');
    });

    container.querySelector('#hoi4m-clear-models')?.addEventListener('click', () => {
        api.cachedModels = [];
        app.saveGlobal();
        renderPage1Api(container, app);
    });

    container.querySelector('#hoi4m-api-save')?.addEventListener('click', () => {
        saveInputsToConfig();
        showToast('API 接口配置已保存', 'success');
    });

    container.querySelector('#hoi4m-fetch-models')?.addEventListener('click', async () => {
        saveInputsToConfig();
        const status = container.querySelector('#hoi4m-api-status');
        status.textContent = '正在拉取模型列表...';
        status.className = 'hoi4m-status-text';
        try {
            const list = await fetchModels(api);
            api.cachedModels = list;
            if (!api.model && list.length) api.model = list[0];
            app.saveGlobal();
            showToast(`成功拉取 ${list.length} 个模型`, 'success');
            renderPage1Api(container, app);
        } catch (err) {
            status.textContent = `拉取失败：${err.message}`;
            status.className = 'hoi4m-status-text is-err';
            showToast(`拉取模型失败：${err.message}`, 'error');
        }
    });

    container.querySelector('#hoi4m-api-test')?.addEventListener('click', async () => {
        saveInputsToConfig();
        const status = container.querySelector('#hoi4m-api-status');
        status.textContent = '正在测试连接...';
        status.className = 'hoi4m-status-text';
        try {
            const res = await testConnection(api);
            status.textContent = `连接成功（${res.elapsedMs} ms）：${res.sample}`;
            status.className = 'hoi4m-status-text is-ok';
            showToast(`API 连接成功 (${res.elapsedMs} ms)`, 'success');
        } catch (err) {
            status.textContent = `连接失败：${err.message}`;
            status.className = 'hoi4m-status-text is-err';
            showToast(`连接失败：${err.message}`, 'error');
        }
    });
}
