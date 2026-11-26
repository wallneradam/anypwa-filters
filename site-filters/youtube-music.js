(() => {
    if (window !== window.top || homeHost !== 'music.youtube.com' || location.hostname !== homeHost) return;

    const promoSelector = 'ytmusic-popup-container [role="dialog"] > ytmusic-mealbar-promo-renderer';
    const dismissSelector = 'yt-button-renderer[dialog-dismiss] button:enabled:not([aria-disabled="true"])';
    let dismissedButton;
    const dismissPromo = () => {
        if (document.readyState === 'loading') return;
        if (!document.querySelector('ytmusic-app-layout[inert]')) {
            dismissedButton = null;
            return;
        }
        for (const promo of document.querySelectorAll(promoSelector)) {
            const button = promo.querySelector(dismissSelector);
            if (!button || button === dismissedButton || !button.getClientRects().length
                || getComputedStyle(button).visibility !== 'visible') continue;
            dismissedButton = button;
            button.click();
            return;
        }
    };
    new MutationObserver(dismissPromo).observe(document, {
        subtree: true, childList: true, attributes: true,
        attributeFilter: ['inert', 'hidden', 'aria-hidden', 'disabled', 'aria-disabled', 'style']
    });
    document.addEventListener('DOMContentLoaded', dismissPromo, { once: true });
    dismissPromo();
})();
