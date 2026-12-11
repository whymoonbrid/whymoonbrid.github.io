(function () {
    // PaperMod may reuse the home footer on paginated home lists.
    var pathname = window.location.pathname;
    if (pathname !== '/' && pathname !== '/index.html') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var title = document.querySelector('.home-info h1');
    if (!title) return;
    var text = title.textContent.trim();
    var characters = Array.from(text);
    if (!characters.length) return;

    // Keep the full accessible heading and reserve the final layout size.
    var reserve = document.createElement('span');
    var visual = document.createElement('span');
    reserve.className = 'typewriter-reserve';
    visual.className = 'typewriter-visual';
    reserve.textContent = text;
    reserve.setAttribute('aria-hidden', 'true');
    visual.setAttribute('aria-hidden', 'true');
    title.setAttribute('aria-label', text);
    title.classList.add('typewriter-heading');
    title.replaceChildren(reserve, visual);

    var index = 0;
    function tick() {
        visual.textContent = characters.slice(0, ++index).join('');
        if (index < characters.length) setTimeout(tick, 38);
        else {
            title.replaceChildren(text);
            title.classList.remove('typewriter-heading');
            title.removeAttribute('aria-label');
        }
    }
    tick();
})();
