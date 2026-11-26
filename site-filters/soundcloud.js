(() => {
    const isSoundCloud = host => host === 'soundcloud.com' || host.endsWith('.soundcloud.com');
    if (!isSoundCloud(homeHost) || !isSoundCloud(location.hostname)) return;
    let dismissed = new WeakSet();
    const dismissSignInOffer = () => {
        if (document.readyState === 'loading') return;
        if (document.body?.style.overflow !== 'hidden') {
            dismissed = new WeakSet();
            return;
        }
        for (const overlay of document.querySelectorAll('[data-testid="tooltip-overlay"][role="dialog"]')) {
            if (!overlay.querySelector('[data-testid="sign-in-link"]')) continue;
            const style = getComputedStyle(overlay);
            if (style.display === 'none' || style.visibility === 'hidden' || Number(style.zIndex) < 0) continue;
            const button = overlay.querySelector('button[data-testid="dismiss-tooltip"]');
            if (!button || button.disabled || dismissed.has(button)) continue;
            dismissed.add(button);
            // Let SoundCloud clear its tooltip state and body scroll lock together.
            button.click();
        }
    };
    new MutationObserver(dismissSignInOffer).observe(document, {
        childList: true, subtree: true, attributes: true,
        attributeFilter: ['class', 'style', 'hidden']
    });
    document.addEventListener('DOMContentLoaded', dismissSignInOffer, { once: true });
    dismissSignInOffer();
})();
