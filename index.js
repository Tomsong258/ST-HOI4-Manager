/**
 * ST-HOI4-Manager - SillyTavern Third-Party Extension
 * Entry point placeholder. Implementation will follow docs/SPEC.md.
 */

const EXTENSION_NAME = 'ST-HOI4-Manager';

function initExtension() {
    console.log(`[${EXTENSION_NAME}] Extension loaded (scaffold v0.1.0).`);
}

if (typeof jQuery !== 'undefined') {
    jQuery(() => {
        initExtension();
    });
} else if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', initExtension);
}
