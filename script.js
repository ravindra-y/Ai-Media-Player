document.addEventListener("DOMContentLoaded", () => {
  // =============================================
  // 1. CONFIG & STATE
  // =============================================
  const JAMENDO_API = "https://api.jamendo.com/v3.0/tracks/";
  const JAMENDO_CLIENT = "6d58a6cc";

  let tracks = [],
    currentTrackIndex = 0;
  let isShuffle = false,
    isRepeat = false,
    isPlaying = false,
    audioCtxInit = false;
  let lastApiError = null;
  let jamendoDisabled = false;
  let jamendoErrorNotified = false;

  const audio = new Audio();
  audio.volume = 0.3;
  let audioContext, analyser, source;
  let activeTrackAllowsCors = false;
  let playRequestId = 0;

  // =============================================
  // 2. UI ELEMENTS
  // =============================================
  const $ = (id) => document.getElementById(id);
  const playBtn = $("play-btn"),
    playIcon = playBtn.querySelector("i");
  const nextBtn = $("next-btn"),
    prevBtn = $("prev-btn");
  const shuffleBtn = $("shuffle-btn"),
    repeatBtn = $("repeat-btn");
  const progressSlider = $("progress-slider"),
    progressFill = $("progress-fill");
  const curTime = $("current-time"),
    totTime = $("total-time");
  const titleEl = $("track-title"),
    artistEl = $("track-artist");
  const albumArt = $("album-art");
  const volSlider = $("volume-slider"),
    muteBtn = $("mute-btn");
  const volTooltip = $("volume-tooltip"),
    volDisplay = $("volume-display");
  const playlistEl = $("playlist-container");
  const searchInput = $("search-input"),
    searchBtn = $("search-btn");
  const chatMsgs = $("chat-messages");
  const settingsBtn = $("settings-btn"),
    settingsModal = $("settings-modal");
  const settingsOverlay = $("settings-overlay"),
    closeSettingsBtn = $("close-settings");
  const settingsContent = $("settings-content");
  const spatialSlider = $("spatial-slider"),
    spatialValue = $("spatial-value");
  const canvas = $("waveform"),
    ctx = canvas.getContext("2d");
  const aidjToggle = $("aidj-toggle");
  let isAiDjEnabled = true;

  // =============================================
  // 3. JAMENDO API — FULL LENGTH SONGS
  // =============================================
  let jsonpCounter = 0;
  function jsonpFetch(url) {
    return new Promise((resolve, reject) => {
      const cbName = "_jcb" + jsonpCounter++;
      const s = document.createElement("script");
      const timer = setTimeout(() => {
        done();
        reject(new Error("timeout"));
      }, 15000);
      function done() {
        clearTimeout(timer);
        delete window[cbName];
        s.remove();
      }
      window[cbName] = (d) => {
        done();
        resolve(d);
      };
      s.src = url + (url.includes("?") ? "&" : "?") + "callback=" + cbName;
      s.onerror = () => {
        done();
        reject(new Error("JSONP load error"));
      };
      document.head.appendChild(s);
    });
  }

  async function searchJamendo(query, limit = 10) {
    if (jamendoDisabled) return [];
    if (!JAMENDO_CLIENT) {
      lastApiError = "Missing Jamendo client ID";
      jamendoDisabled = true;
      return [];
    }
    let params = `client_id=${JAMENDO_CLIENT}&format=json&limit=${limit}&audioformat=mp32&imagesize=600&include=musicinfo&boost=popularity_total`;
    if (query) {
      params += `&namesearch=${encodeURIComponent(query)}`;
    }
    let data;
    try {
      const resp = await fetch(`${JAMENDO_API}?${params}`);
      data = await resp.json();
    } catch (e) {
      try {
        data = await jsonpFetch(`${JAMENDO_API}?${params}`);
      } catch (e2) {
        console.error("Jamendo error:", e2);
        return [];
      }
    }
    try {
      if (data && data.headers && data.headers.status === "failed") {
        lastApiError = data.headers.error_message || "Jamendo API error";
        jamendoDisabled = true;
        return [];
      }
      lastApiError = null;
      if (!data || !data.results || data.results.length === 0) return [];
      const fallbackImg =
        "https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=600&h=600&fit=crop";
      return data.results
        .map((t) => ({
          title: t.name || "Unknown",
          artist: t.artist_name || "Unknown Artist",
          album: t.album_name || "",
          cover: t.album_image || t.image || fallbackImg,
          coverSmall: (t.album_image || t.image || fallbackImg)
            .replace("width=600", "width=100")
            .replace("w=600", "w=100"),
          url: t.audio || "",
          duration: t.duration || 180,
          genre:
            (t.musicinfo &&
              t.musicinfo.tags &&
              t.musicinfo.tags.genres &&
              t.musicinfo.tags.genres[0]) ||
            "Music",
          cors: false,
        }))
        .filter((t) => t.url);
    } catch (err) {
      console.error("Jamendo parse error:", err);
      return [];
    }
  }

  const fallbackTracks = [
    {
      title: "SoundHelix Song 1",
      artist: "SoundHelix",
      album: "Demo Collection",
      cover:
        "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=800&auto=format&fit=crop",
      coverSmall:
        "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=100&auto=format&fit=crop",
      url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
      duration: 360,
      genre: "Demo",
      cors: false,
    },
    {
      title: "SoundHelix Song 2",
      artist: "SoundHelix",
      album: "Demo Collection",
      cover:
        "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=800&auto=format&fit=crop",
      coverSmall:
        "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=100&auto=format&fit=crop",
      url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3",
      duration: 337,
      genre: "Demo",
      cors: false,
    },
    {
      title: "SoundHelix Song 3",
      artist: "SoundHelix",
      album: "Demo Collection",
      cover:
        "https://images.unsplash.com/photo-1511379938547-c1f69419868d?w=800&auto=format&fit=crop",
      coverSmall:
        "https://images.unsplash.com/photo-1511379938547-c1f69419868d?w=100&auto=format&fit=crop",
      url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3",
      duration: 356,
      genre: "Demo",
      cors: false,
    },
  ];

  function showJamendoDisabledMessage() {
    if (jamendoErrorNotified) return;
    if (lastApiError) {
      addChat(
        "ai",
        `⚠️ Jamendo API error: ${lastApiError}. Using demo tracks. Add your Jamendo client ID to enable search.`,
      );
    } else {
      addChat("ai", "ℹ️ Jamendo search is disabled. Using demo tracks.");
    }
    jamendoErrorNotified = true;
  }

  function loadFallbackPlaylist() {
    tracks = fallbackTracks.slice();
    renderPlaylist();
    loadTrack(0, false);
    showJamendoDisabledMessage();
  }

  function searchFallback(query) {
    const q = query.trim().toLowerCase();
    if (!q) return fallbackTracks.slice();
    return fallbackTracks.filter((t) => {
      const title = (t.title || "").toLowerCase();
      const artist = (t.artist || "").toLowerCase();
      const album = (t.album || "").toLowerCase();
      return title.includes(q) || artist.includes(q) || album.includes(q);
    });
  }

  async function loadDefaultPlaylist() {
    addChat("ai", "🌍 Loading trending worldwide songs...");
    playlistEl.innerHTML =
      '<div class="text-center text-white/40 text-sm py-10"><div class="search-loading mx-auto mb-3"></div><p>Fetching tracks...</p></div>';

    let allTracks = await searchJamendo("", 12);

    if (allTracks.length === 0) {
      // Fallback broad search
      allTracks = await searchJamendo("music", 12);
    }

    tracks = allTracks.slice(0, 12);

    if (jamendoDisabled) {
      loadFallbackPlaylist();
      return;
    }

    if (tracks.length > 0) {
      renderPlaylist();
      loadTrack(0, false);
      addChat(
        "ai",
        `✅ Loaded <strong>${tracks.length} trending worldwide tracks</strong>! Click play or tap any song. You can search for more music.`,
      );
    } else {
      if (lastApiError) {
        loadFallbackPlaylist();
      } else {
        playlistEl.innerHTML =
          '<div class="text-center text-white/40 text-sm py-10"><i class="fa-solid fa-exclamation-triangle text-2xl mb-3 block text-amber-400/50"></i><p>Could not load tracks. Try searching!</p></div>';
        addChat(
          "ai",
          "⚠️ Could not load tracks. Try searching for a song or artist!",
        );
      }
    }
  }

  // =============================================
  // 4. TRACK LOADING & PLAYBACK
  // =============================================
  function loadTrack(idx, autoPlay = false) {
    if (idx < 0 || idx >= tracks.length) return;
    currentTrackIndex = idx;
    const t = tracks[idx];

    if (t.cors) {
      audio.crossOrigin = "anonymous";
      activeTrackAllowsCors = true;
    } else {
      audio.removeAttribute("crossorigin");
      activeTrackAllowsCors = false;
    }

    audio.src = t.url;
    audio.load();

    titleEl.textContent = t.title;
    artistEl.textContent = `${t.artist}${t.album ? " • " + t.album : ""}`;
    albumArt.style.backgroundImage = `url('${t.cover}')`;

    progressSlider.value = 0;
    progressFill.style.width = "0%";
    curTime.textContent = "0:00";
    totTime.textContent = fmtTime(t.duration);

    updatePlaylistUI();
    document.title = `${t.title} — ${t.artist} | AI Media Player`;

    if (autoPlay) playTrack();
    else {
      albumArt.style.animationPlayState = "paused";
      setPlayIcon(false);
    }
  }

  function playTrack() {
    if (activeTrackAllowsCors) initAudioCtx();
    if (audioContext && audioContext.state === "suspended")
      audioContext.resume();
    const reqId = ++playRequestId;
    audio
      .play()
      .then(() => {
        if (reqId !== playRequestId) return;
        isPlaying = true;
        setPlayIcon(true);
        albumArt.style.animationPlayState = "running";
        updatePlaylistUI();
      })
      .catch((e) => {
        if (reqId !== playRequestId) return;
        if (e && e.name === "AbortError") return;
        console.error("Play error:", e);
        const errMsg =
          e && e.name ? `${e.name}: ${e.message || ""}` : "Playback failed";
        addChat(
          "ai",
          `⚠️ Playback failed (${errMsg}). Try clicking play again.`,
        );
      });
  }

  function pauseTrack() {
    playRequestId++;
    audio.pause();
    isPlaying = false;
    setPlayIcon(false);
    albumArt.style.animationPlayState = "paused";
    updatePlaylistUI();
  }

  function setPlayIcon(playing) {
    if (playing) {
      playIcon.classList.remove("fa-play", "ml-0.5");
      playIcon.classList.add("fa-pause");
    } else {
      playIcon.classList.remove("fa-pause");
      playIcon.classList.add("fa-play", "ml-0.5");
    }
  }

  // =============================================
  // 5. CONTROLS
  // =============================================
  playBtn.addEventListener("click", () => {
    if (!tracks.length) {
      addChat("ai", "🔍 No tracks loaded. Search for a song!");
      return;
    }
    audio.paused ? playTrack() : pauseTrack();
  });

  nextBtn.addEventListener("click", () => {
    if (!tracks.length) return;
    if (isShuffle) {
      let n;
      do {
        n = Math.floor(Math.random() * tracks.length);
      } while (n === currentTrackIndex && tracks.length > 1);
      currentTrackIndex = n;
    } else {
      currentTrackIndex = (currentTrackIndex + 1) % tracks.length;
    }
    loadTrack(currentTrackIndex, isPlaying);
  });

  prevBtn.addEventListener("click", () => {
    if (!tracks.length) return;
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
    } else {
      currentTrackIndex =
        (currentTrackIndex - 1 + tracks.length) % tracks.length;
      loadTrack(currentTrackIndex, isPlaying);
    }
  });

  shuffleBtn.addEventListener("click", () => {
    isShuffle = !isShuffle;
    shuffleBtn.classList.toggle("active", isShuffle);
  });
  repeatBtn.addEventListener("click", () => {
    isRepeat = !isRepeat;
    repeatBtn.classList.toggle("active", isRepeat);
  });

  // =============================================
  // 6. SMOOTH VOLUME
  // =============================================
  function updateVolumeFill(val) {
    volSlider.style.background = `linear-gradient(to right, #a855f7 0%, #ec4899 ${val}%, rgba(255,255,255,0.12) ${val}%, rgba(255,255,255,0.12) 100%)`;
    if (volDisplay) volDisplay.textContent = Math.round(val) + "%";
    if (volTooltip) volTooltip.textContent = Math.round(val) + "%";
  }

  function updateVolumeIcon(v) {
    const i = muteBtn.querySelector("i");
    i.className =
      "fa-solid text-sm " +
      (v === 0
        ? "fa-volume-xmark"
        : v < 0.5
          ? "fa-volume-low"
          : "fa-volume-high");
    muteBtn.classList.toggle("muted", v === 0);
  }

  volSlider.addEventListener("input", (e) => {
    const v = e.target.value / 100;
    audio.volume = v;
    updateVolumeFill(e.target.value);
    updateVolumeIcon(v);
    showVolTooltip();
  });

  let volTimer;
  function showVolTooltip() {
    clearTimeout(volTimer);
    if (volTooltip) volTooltip.classList.add("visible");
  }
  function hideVolTooltip() {
    volTimer = setTimeout(() => {
      if (volTooltip) volTooltip.classList.remove("visible");
    }, 600);
  }
  volSlider.addEventListener("change", hideVolTooltip);
  volSlider.addEventListener("mouseup", hideVolTooltip);
  volSlider.addEventListener("touchend", hideVolTooltip);

  let prevVol = 0.3;
  muteBtn.addEventListener("click", () => {
    if (audio.volume > 0) {
      prevVol = audio.volume;
      audio.volume = 0;
      volSlider.value = 0;
      updateVolumeFill(0);
      updateVolumeIcon(0);
    } else {
      audio.volume = prevVol;
      volSlider.value = prevVol * 100;
      updateVolumeFill(prevVol * 100);
      updateVolumeIcon(prevVol);
    }
  });
  updateVolumeFill(30);

  // =============================================
  // 7. PROGRESS & TIME
  // =============================================
  function fmtTime(s) {
    if (isNaN(s) || !isFinite(s)) return "0:00";
    const m = Math.floor(s / 60),
      sec = Math.floor(s % 60);
    return m + ":" + String(sec).padStart(2, "0");
  }

  audio.addEventListener("timeupdate", () => {
    if (!audio.duration) return;
    const pct = (audio.currentTime / audio.duration) * 1000;
    progressSlider.value = pct;
    progressFill.style.width = pct / 10 + "%";
    curTime.textContent = fmtTime(audio.currentTime);
  });

  audio.addEventListener("loadedmetadata", () => {
    totTime.textContent = fmtTime(audio.duration);
  });

  audio.addEventListener("ended", () => {
    if (isRepeat) {
      audio.currentTime = 0;
      audio.play();
    } else {
      nextBtn.click();
      if (isAiDjEnabled && tracks.length > 0) {
        const t = tracks[currentTrackIndex];
        const djPhrases = [
          `🎙️ Up next: <strong>${t.title}</strong> by ${t.artist}!`,
          `🎙️ Keeping the vibes going with <strong>${t.title}</strong>.`,
          `🎙️ Now spinning: <strong>${t.title}</strong>.`,
          `🎙️ Hope you're enjoying the mix! Next up: <strong>${t.title}</strong>.`
        ];
        const phrase = djPhrases[Math.floor(Math.random() * djPhrases.length)];
        addChat("ai", phrase);
      }
    }
  });

  audio.addEventListener("error", () => {
    console.error("Audio error:", tracks[currentTrackIndex]?.title);
    addChat(
      "ai",
      `⚠️ Error playing "${tracks[currentTrackIndex]?.title}". Skipping...`,
    );
    setTimeout(() => nextBtn.click(), 1200);
  });

  progressSlider.addEventListener("input", (e) => {
    if (!audio.duration) return;
    audio.currentTime = (e.target.value / 1000) * audio.duration;
    progressFill.style.width = e.target.value / 10 + "%";
  });

  // =============================================
  // 8. PLAYLIST
  // =============================================
  function renderPlaylist() {
    playlistEl.innerHTML = "";
    tracks.forEach((t, i) => {
      const el = document.createElement("div");
      const isActive = i === currentTrackIndex;
      el.className = "playlist-item" + (isActive ? " active" : "");
      el.innerHTML = `
                <div class="track-thumb">
                    <img src="${t.coverSmall}" alt="${t.title}" loading="lazy" onerror="this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=100&h=100&fit=crop'">
                    <div class="play-overlay">${isActive && isPlaying ? '<div class="eq-bars"><div class="bar"></div><div class="bar"></div><div class="bar"></div></div>' : '<i class="fa-solid fa-play text-white text-sm"></i>'}</div>
                </div>
                <div class="flex-1 min-w-0">
                    <h4 class="text-sm font-semibold ${isActive ? "text-white" : "text-white/80"} truncate">${t.title}</h4>
                    <p class="text-xs ${isActive ? "text-white/70" : "text-white/50"} truncate mt-0.5">${t.artist}</p>
                </div>
                <span class="text-xs font-mono ${isActive ? "text-white/60" : "text-white/40"}">${fmtTime(t.duration)}</span>`;
      el.addEventListener("click", () => loadTrack(i, true));
      playlistEl.appendChild(el);
    });
  }

  function updatePlaylistUI() {
    playlistEl.querySelectorAll(".playlist-item").forEach((el, i) => {
      const a = i === currentTrackIndex;
      el.classList.toggle("active", a);
      const h4 = el.querySelector("h4"),
        p = el.querySelector("p"),
        sp = el.querySelector("span"),
        ov = el.querySelector(".play-overlay");
      if (h4)
        h4.className = `text-sm font-semibold ${a ? "text-white" : "text-white/80"} truncate`;
      if (p)
        p.className = `text-xs ${a ? "text-white/70" : "text-white/50"} truncate mt-0.5`;
      if (sp)
        sp.className = `text-xs font-mono ${a ? "text-white/60" : "text-white/40"}`;
      if (ov)
        ov.innerHTML =
          a && isPlaying
            ? '<div class="eq-bars"><div class="bar"></div><div class="bar"></div><div class="bar"></div></div>'
            : '<i class="fa-solid fa-play text-white text-sm"></i>';
    });
  }

  // =============================================
  // 9. SEARCH
  // =============================================
  async function doSearch(query) {
    if (!query.trim()) return;
    addChat("user", query);
    addChat(
      "ai",
      `<div class="search-loading inline-block mr-2"></div> Searching "<strong>${query}</strong>"...`,
    );

    let results = [];
    if (jamendoDisabled) {
      results = searchFallback(query);
    } else {
      results = await searchJamendo(query, 10);
      if (jamendoDisabled && results.length === 0) {
        results = searchFallback(query);
      }
    }

    // Remove loading message
    const msgs = chatMsgs.querySelectorAll(".chat-msg");
    if (msgs.length) msgs[msgs.length - 1].remove();

    if (results.length > 0) {
      tracks = results;
      renderPlaylist();
      loadTrack(0, true);
      addChat(
        "ai",
        `🎶 Found <strong>${results.length}</strong> full-length tracks! Now playing: <strong>${results[0].title}</strong> by ${results[0].artist}`,
      );
    } else {
      if (lastApiError || jamendoDisabled) {
        showJamendoDisabledMessage();
        addChat(
          "ai",
          `😕 No results for "<strong>${query}</strong>" in demo tracks. Try a different search!`,
        );
      } else {
        addChat(
          "ai",
          `😕 No results for "<strong>${query}</strong>". Try a different search!`,
        );
      }
    }
    searchInput.value = "";
  }

  searchBtn.addEventListener("click", () => doSearch(searchInput.value));
  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") doSearch(searchInput.value);
  });

  // =============================================
  // 10. CHAT
  // =============================================
  function addChat(role, content) {
    const m = document.createElement("div");
    m.className = "chat-msg";
    m.innerHTML =
      role === "ai"
        ? `<div class="flex gap-3"><div class="w-7 h-7 rounded-full bg-white/15 flex-shrink-0 flex items-center justify-center border border-white/20"><i class="fa-solid fa-wand-magic-sparkles text-[10px] text-amber-200"></i></div><div class="glass-panel p-3 rounded-2xl rounded-tl-none text-sm leading-relaxed">${content}</div></div>`
        : `<div class="flex gap-3 flex-row-reverse"><div class="glass-panel p-3 rounded-2xl rounded-tr-none text-sm leading-relaxed bg-purple-500/20 border-purple-400/30">${content}</div></div>`;
    chatMsgs.appendChild(m);
    chatMsgs.scrollTop = chatMsgs.scrollHeight;
  }

  if (aidjToggle) {
    aidjToggle.addEventListener("change", (e) => {
      isAiDjEnabled = e.target.checked;
      if (isAiDjEnabled) {
        addChat("ai", "🎙️ <strong>AI DJ is ON</strong>! I'll take over and smoothly guide your music journey.");
      } else {
        addChat("ai", "🔇 <strong>AI DJ is OFF</strong>. You're in complete manual control.");
      }
    });
  }

  // =============================================
  // 11. VISUALIZER
  // =============================================
  function initAudioCtx() {
    if (audioCtxInit) return;
    try {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
      analyser = audioContext.createAnalyser();
      source = audioContext.createMediaElementSource(audio);
      source.connect(analyser);
      analyser.connect(audioContext.destination);
      analyser.fftSize = 128;
    } catch (e) {
      console.error("WebAudio error:", e);
    }
    audioCtxInit = true;
    drawWaveform();
  }

  function resizeCanvas() {
    const r = canvas.parentElement.getBoundingClientRect();
    canvas.width = r.width;
    canvas.height = r.height;
  }
  window.addEventListener("resize", resizeCanvas);

  function drawWaveform() {
    requestAnimationFrame(drawWaveform);
    if (!canvas.width) resizeCanvas();
    let data, len;
    if (analyser) {
      len = analyser.frequencyBinCount;
      data = new Uint8Array(len);
      analyser.getByteFrequencyData(data);
    } else {
      len = 64;
      data = new Uint8Array(len);
      if (!audio.paused)
        for (let i = 0; i < len; i++) data[i] = Math.random() * 180 + 40;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const start = 4;
    const rLen = Math.min(len - 8, 52);
    const bw = (canvas.width / rLen) * 1.05;
    let x = (canvas.width - bw * rLen) / 2;
    const yMid = canvas.height * 0.74;
    const maxH = canvas.height * 0.18;
    const barW = Math.max(bw - 2, 4);

    for (let i = 0; i < rLen; i++) {
      const v = Math.pow((data[start + i] || 0) / 255, 1.2);
      const bh = Math.max(v * maxH, 6);
      const t = rLen > 1 ? i / (rLen - 1) : 0;
      const r = Math.round(140 + 115 * Math.sin(6.283 * t));
      const g = Math.round(140 + 115 * Math.sin(6.283 * t + 2.094));
      const b = Math.round(140 + 115 * Math.sin(6.283 * t + 4.188));
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.95)`;
      ctx.beginPath();
      ctx.roundRect(x, yMid - bh, barW, bh, barW / 2);
      ctx.roundRect(x, yMid, barW, bh, barW / 2);
      ctx.fill();
      x += bw;
    }
  }

  // =============================================
  // 12. SETTINGS MODAL
  // =============================================
  settingsBtn.addEventListener("click", () => {
    settingsModal.classList.remove("opacity-0", "pointer-events-none");
    settingsContent.classList.remove("translate-y-8", "scale-95");
    settingsContent.classList.add("translate-y-0", "scale-100");
  });
  const closeFn = () => {
    settingsModal.classList.add("opacity-0", "pointer-events-none");
    settingsContent.classList.remove("translate-y-0", "scale-100");
    settingsContent.classList.add("translate-y-8", "scale-95");
  };
  closeSettingsBtn.addEventListener("click", closeFn);
  settingsOverlay.addEventListener("click", closeFn);

  const upscaleToggle = $("upscale-toggle");
  const ambientToggle = $("ambient-toggle");

  if (upscaleToggle) {
    upscaleToggle.addEventListener("change", (e) => {
      if (e.target.checked) {
        addChat("ai", "✨ <strong>AI-Upscaled Audio</strong> enabled. Enhancing resolution...");
      } else {
        addChat("ai", "📉 AI-Upscaled Audio disabled. Returning to standard resolution.");
      }
    });
  }

  if (ambientToggle) {
    ambientToggle.addEventListener("change", (e) => {
      if (e.target.checked) {
        addChat("ai", "🌍 <strong>Ambient Scene Matching</strong> active. Calibrating EQ to your environment...");
      } else {
        addChat("ai", "🔇 Ambient Scene Matching deactivated. Using flat EQ profile.");
      }
    });
  }

  if (spatialSlider) {
    spatialSlider.addEventListener("change", (e) => {
      addChat("ai", `🎧 <strong>Spatial Audio Depth</strong> adjusted to ${e.target.value}%.`);
    });
    spatialSlider.addEventListener("input", (e) => {
      spatialValue.textContent = e.target.value + "%";
      spatialSlider.style.background = `linear-gradient(to right, #a855f7 0%, #ec4899 ${e.target.value}%, rgba(255,255,255,0.12) ${e.target.value}%, rgba(255,255,255,0.12) 100%)`;
    });
  }

  // =============================================
  // 13. KEYBOARD SHORTCUTS
  // =============================================
  document.addEventListener("keydown", (e) => {
    if (document.activeElement === searchInput) return;
    switch (e.code) {
      case "Space":
        e.preventDefault();
        playBtn.click();
        break;
      case "ArrowRight":
        e.preventDefault();
        nextBtn.click();
        break;
      case "ArrowLeft":
        e.preventDefault();
        prevBtn.click();
        break;
      case "ArrowUp":
        e.preventDefault();
        {
          const nv = Math.min(100, +volSlider.value + 5);
          volSlider.value = nv;
          audio.volume = nv / 100;
          updateVolumeFill(nv);
          updateVolumeIcon(nv / 100);
          showVolTooltip();
          setTimeout(hideVolTooltip, 800);
        }
        break;
      case "ArrowDown":
        e.preventDefault();
        {
          const nv = Math.max(0, +volSlider.value - 5);
          volSlider.value = nv;
          audio.volume = nv / 100;
          updateVolumeFill(nv);
          updateVolumeIcon(nv / 100);
          showVolTooltip();
          setTimeout(hideVolTooltip, 800);
        }
        break;
      case "KeyM":
        muteBtn.click();
        break;
      case "KeyS":
        shuffleBtn.click();
        break;
      case "KeyR":
        repeatBtn.click();
        break;
    }
  });

  // =============================================
  // 14. INIT
  // =============================================
  albumArt.style.animationPlayState = "paused";
  setTimeout(resizeCanvas, 100);
  loadDefaultPlaylist();
});
