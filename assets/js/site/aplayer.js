(function () {
    var STORAGE_KEY = 'my-aplayer-state';
    var saved = {};
    try {
        saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
    } catch (e) {
        saved = {};
    }

    var box = document.getElementById('my-aplayer-box');
    var launcher = document.getElementById('music-launcher');
    var chip = document.getElementById('resume-music');
    var ap = null;
    var loading = false;
    var waiters = [];

    // 上次是播放中的话，先在按钮旁提供续播入口，不提前加载播放器
    if (saved.playing && !window.matchMedia('(max-width: 768px)').matches) {
        chip.hidden = false;
    }

    function saveState() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                index: ap.list.index,
                time: ap.audio.currentTime || 0,
                volume: ap.audio.volume,
                playing: !ap.audio.paused && !ap.audio.ended
            }));
        } catch (e) {}
    }

    function createPlayer() {
        ap = new APlayer({
            container: document.getElementById('aplayer'),
            autoplay: false,
            theme: '#00adb5',
            loop: 'all',
            order: 'list',
            volume: 0.5,
            audio: [
                { name: '江河日上', artist: 'Fayzz', url: '/music/Fayzz - 江河日上.mp3' },
                { name: 'When It Rains', artist: 'KIAH', url: '/music/KIAH - When It Rains.mp3' },
                { name: 'Shades', artist: '顾忠山', url: '/music/顾忠山 - Shades.mp3' },
                { name: 'Welcome To Va-11 Hall-A', artist: 'Garoad', url: '/music/Garoad - Welcome To Va-11 Hall-A.mp3' }
            ]
        });

        if (Number.isInteger(saved.index) && ap.list.audios[saved.index]) {
            ap.list.switch(saved.index);
        }
        if (typeof saved.volume === 'number') {
            ap.volume(saved.volume, true);
        }
        if (typeof saved.time === 'number' && saved.time > 1) {
            var resumeTime = saved.time;
            var applySeek = function () {
                try { ap.audio.currentTime = resumeTime; } catch (e) {}
            };
            if (ap.audio.readyState >= 1) {
                applySeek();
            } else {
                ap.audio.addEventListener('loadedmetadata', applySeek, { once: true });
            }
        }

        ap.on('play', function () {
            if (chip) chip.hidden = true;
            saveState();
        });
        ap.on('pause', saveState);
        ap.on('ended', saveState);

        setInterval(function () {
            if (!ap.audio.paused) saveState();
        }, 2000);
        window.addEventListener('pagehide', saveState);

        box.hidden = false;
        launcher.hidden = true;
    }

    function loadPlayer() {
        if (ap) return Promise.resolve(ap);
        if (!loading) {
            loading = true;

            var css = document.createElement('link');
            css.rel = 'stylesheet';
            css.href = '/vendor/aplayer/APlayer.min.css';
            document.head.appendChild(css);

            var js = document.createElement('script');
            js.src = '/vendor/aplayer/APlayer.min.js';
            js.onload = function () {
                loading = false;
                createPlayer();
                waiters.splice(0).forEach(function (resolve) { resolve(ap); });
            };
            js.onerror = function () {
                loading = false;
                waiters = [];
            };
            document.head.appendChild(js);
        }
        return new Promise(function (resolve) { waiters.push(resolve); });
    }

    launcher.addEventListener('click', function () {
        loadPlayer();
    });

    if (chip) {
        chip.addEventListener('click', function () {
            chip.hidden = true;
            loadPlayer().then(function (player) { player.play(); });
        });
    }
})();
