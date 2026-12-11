(function () {
    var clock = document.getElementById('my-clock');
    if (clock) {
        function updateClock() {
            clock.innerText = new Date().toLocaleString('zh-CN', { hour12: false });
        }
        updateClock();
        setInterval(updateClock, 1000);
    }

    var progressBar = document.getElementById('reading-progress');
    if (progressBar) {
        window.addEventListener('scroll', function () {
            var root = document.documentElement;
            var scrollTop = document.body.scrollTop || root.scrollTop;
            var height = root.scrollHeight - root.clientHeight;
            if (height > 0) progressBar.style.width = (scrollTop / height) * 100 + '%';
        });
    }

    function closeMoreMenu() {
        document.querySelectorAll('.menu-more details[open]').forEach(function (details) {
            details.open = false;
        });
    }
    document.addEventListener('click', function (event) {
        if (!event.target.closest('.menu-more')) closeMoreMenu();
    });
    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') closeMoreMenu();
    });

    // PaperMod caches the footer across pages of the same kind/layout. Decide
    // whether to fetch the comments controller using the actual browser page.
    var config = document.currentScript.dataset;
    var pathname = window.location.pathname;
    var placement = pathname.includes('/posts/') ? 'post' : pathname.includes('/guestbook/') ? 'guestbook' : '';
    var container = placement === 'post' ? document.querySelector('footer')
        : placement === 'guestbook' ? document.getElementById('guestbook-giscus') : null;
    if (container) {
        var script = document.createElement('script');
        script.src = config.giscusSrc;
        script.integrity = config.giscusIntegrity;
        script.crossOrigin = 'anonymous';
        script.dataset.placement = placement;
        script.dataset.repo = config.giscusRepo;
        script.dataset.repoId = config.giscusRepoId;
        script.dataset.category = config.giscusCategory;
        script.dataset.categoryId = config.giscusCategoryId;
        document.head.appendChild(script);
    }
})();

// Delegate before downloading the vendor assets so the first click still opens.
(function () {
    var SELECTOR = "[data-fancybox], .post-content img, .photo-gallery img";
    var OPTIONS = {
        Toolbar: { display: { left: ["infobar"], middle: [], right: ["download", "zoomIn", "zoomOut", "rotate", "close"] } }
    };
    var state = 0; // 0 未加载，1 加载中，2 已绑定
    var queued = null;

    function openImage(img) {
        var groupName = img.getAttribute("data-fancybox");
        var group = groupName
            ? Array.prototype.slice.call(document.querySelectorAll('[data-fancybox="' + groupName + '"]'))
            : [img];
        var items = group.map(function (el) {
            return { src: el.currentSrc || el.src, type: "image" };
        });
        Fancybox.show(items, Object.assign({ startIndex: Math.max(0, group.indexOf(img)) }, OPTIONS));
    }

    function ensureReady(done) {
        if (state === 2) {
            if (done) done();
            return;
        }
        if (done) queued = done;
        if (state === 1) return;
        state = 1;

        var css = document.createElement("link");
        css.rel = "stylesheet";
        css.href = "/vendor/fancybox/fancybox.css";
        document.head.appendChild(css);

        var script = document.createElement("script");
        script.src = "/vendor/fancybox/fancybox.umd.js";
        script.onload = function () {
            Fancybox.bind(SELECTOR, OPTIONS);
            state = 2;
            var fn = queued;
            queued = null;
            if (fn) fn();
        };
        script.onerror = function () {
            state = 0;
            queued = null;
        };
        document.head.appendChild(script);
    }

    document.addEventListener("mouseover", function (e) {
        if (e.target.closest && e.target.closest(SELECTOR)) ensureReady();
    }, true);
    document.addEventListener("touchstart", function (e) {
        if (e.target.closest && e.target.closest(SELECTOR)) ensureReady();
    }, { passive: true, capture: true });

    document.addEventListener("click", function (e) {
        var img = e.target.closest && e.target.closest(SELECTOR);
        if (!img) return;
        if (state === 2) return; // Fancybox 已接管点击
        e.preventDefault();
        ensureReady(function () { openImage(img); });
    }, true);
})();
