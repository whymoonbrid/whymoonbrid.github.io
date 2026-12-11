(function () {
    const config = document.currentScript.dataset;

    function isDarkMode() {
        return document.documentElement.classList.contains('dark') || document.documentElement.getAttribute('data-theme') === 'dark';
    }

    function getContainer() {
        if (config.placement === 'post') {
            var footer = document.querySelector('footer');
            if (!footer) return null;
            var el = document.getElementById('my-custom-giscus');
            if (!el) {
                el = document.createElement('div');
                el.id = 'my-custom-giscus';
                el.style.cssText = "margin: 40px auto !important; width: 100% !important; max-width: 700px !important; padding: 20px; backdrop-filter: blur(10px); border-radius: 16px; box-shadow: 0 8px 20px rgba(0,0,0,0.1); transition: background-color 0.3s;";
                footer.parentNode.insertBefore(el, footer);
            }
            el.style.display = 'none';
            return el;
        }
        if (config.placement === 'guestbook') {
            var gb = document.getElementById('guestbook-giscus');
            if (gb) gb.style.display = 'none';
            return gb;
        }
        return null;
    }

    function sendThemeToGiscus(iframe) {
        if (!iframe || !iframe.contentWindow) return;
        const theme = isDarkMode() ? "dark_dimmed" : "light";
        iframe.contentWindow.postMessage({ giscus: { setConfig: { theme: theme } } }, 'https://giscus.app');
    }

    function injectGiscus(container) {
        if (container.dataset.comments === 'giscus') return;
        container.dataset.comments = 'giscus';
        container.style.backgroundColor = isDarkMode() ? "rgba(30, 30, 30, 0.7)" : "rgba(255, 255, 255, 0.7)";
        var script = document.createElement('script');
        script.src = "https://giscus.app/client.js";
        script.setAttribute("data-repo", config.repo);
        script.setAttribute("data-repo-id", config.repoId);
        script.setAttribute("data-category", config.category);
        script.setAttribute("data-category-id", config.categoryId);
        script.setAttribute("data-mapping", "pathname");
        script.setAttribute("data-strict", "0");
        script.setAttribute("data-reactions-enabled", "1");
        script.setAttribute("data-emit-metadata", "0");
        script.setAttribute("data-input-position", "bottom");
        script.setAttribute("data-theme", isDarkMode() ? "dark_dimmed" : "light");
        script.setAttribute("data-lang", "zh-CN");
        script.setAttribute("crossorigin", "anonymous");
        script.async = true;
        container.appendChild(script);
    }

    var container = getContainer();
    if (!container) return;

    // 延迟注入：滚到接近评论区时才加载 Giscus。
    // Giscus 是指向 giscus.app 的跨域 iframe，且高度靠 postMessage 动态撑开。部分 App 内置浏览器
    // （如 QQ）遇到页面里的第三方跨域 iframe，会把它"提拉"成独立窗口，并在 iframe 插入/撑高时
    // 把父页面强制滚动到评论区——一打开文章就被拽到底部，观感很差。
    // 延后加载后首屏没有 iframe，既不会被提拉、也不会跳走，还省下首屏对 GitHub API 的请求。
    var sentinel = document.createElement('div');
    sentinel.id = 'giscus-sentinel';
    sentinel.setAttribute('aria-hidden', 'true');
    sentinel.style.cssText = 'margin: 30px auto; width: 100%; max-width: 700px; text-align: center; color: #888; font-size: 13px;';
    sentinel.textContent = '评论区加载中…';
    container.parentNode.insertBefore(sentinel, container);

    function loadGiscus() {
        if (container.dataset.comments === 'giscus') return;
        container.style.display = '';
        injectGiscus(container);
        if (sentinel.parentNode) sentinel.parentNode.removeChild(sentinel);
    }

    if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (entries) {
            for (var i = 0; i < entries.length; i++) {
                if (entries[i].isIntersecting) {
                    io.disconnect();
                    loadGiscus();
                    return;
                }
            }
        }, { rootMargin: '800px 0px' });
        io.observe(sentinel);
    } else {
        loadGiscus();
    }

    const observer = new MutationObserver(() => {
        container.style.backgroundColor = isDarkMode() ? "rgba(30, 30, 30, 0.7)" : "rgba(255, 255, 255, 0.7)";
        document.querySelectorAll('iframe.giscus-frame').forEach(sendThemeToGiscus);
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });

    window.addEventListener('message', function (event) {
        if (event.origin !== "https://giscus.app") return;
        if (event.data && typeof event.data.giscus === 'object' && event.data.giscus) {
            if ('resizeHeight' in event.data.giscus || 'discussion' in event.data.giscus) {
                document.querySelectorAll('iframe.giscus-frame').forEach(sendThemeToGiscus);
            }
        }
    });
})();
