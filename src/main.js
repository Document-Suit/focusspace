import './style.css';
// ==========================================
// --- DOM ELEMENTS & INITIALIZATION ---
// ==========================================

const timerDisplay = document.getElementById('timer-display');
const btnToggle = document.getElementById('btn-toggle');
const modeFocus = document.getElementById('mode-focus');
const modeBreak = document.getElementById('mode-break');
const btnMute = document.getElementById('btn-mute');

const selectLofi = document.getElementById('select-lofi');
const btnLofiToggle = document.getElementById('btn-lofi-toggle');
const iconLofiPlay = document.getElementById('icon-lofi-play');
const sliderLofi = document.getElementById('slider-lofi');
const valLofi = document.getElementById('val-lofi');

// Theme DOM Elements
const bgTheme = document.getElementById('bg-theme');
const btnPrevTheme = document.getElementById('btn-prev-theme');
const btnNextTheme = document.getElementById('btn-next-theme');

const channels = ['ch1', 'ch2', 'ch3'];
const audioControls = {};
channels.forEach(ch => {
    audioControls[ch] = {
        slider: document.getElementById(`slider-${ch}`),
        val: document.getElementById(`val-${ch}`),
        select: document.getElementById(`select-${ch}`)
    };
});

// SVG Icons
const svgPlay = `<path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clip-rule="evenodd"></path>`;
const svgPause = `<path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"></path>`;

// ==========================================
// --- STATE & CACHING (LOCAL STORAGE) ---
// ==========================================

let timeLeft = 25 * 60;
let timerId = null;
let isRunning = false;
let currentMode = 'focus';
let isLofiPlaying = false; 

// Theme Array & State (All 4 states!)
const themes = [
    'default',          // 0: Your standard blue background
    '/gifs/theme1.gif', // 1: First animated theme
    '/gifs/theme2.gif', // 2: Second animated theme
    '/gifs/theme3.gif'  // 3: Third animated theme
];
// ALWAYS starts at 0 (default) on page load
let currentThemeIndex = 0;

// Initialize Lo-Fi Audio and set default source immediately
const lofiAudio = new Audio();
lofiAudio.loop = true;
lofiAudio.src = selectLofi.value; 

// Load settings from cache (Theme is kept OUT of here so it starts fresh every time)
function loadSettings() {
    const saved = localStorage.getItem('focusSpaceSettings');
    if (saved) {
        const settings = JSON.parse(saved);
        
        channels.forEach(ch => {
            if (settings[ch]) {
                audioControls[ch].slider.value = settings[ch].vol;
                audioControls[ch].val.textContent = `${settings[ch].vol}%`;
                audioControls[ch].select.value = settings[ch].src;
            }
        });
        
        if (settings.lofi) {
            sliderLofi.value = settings.lofi.vol;
            valLofi.textContent = `${settings.lofi.vol}%`;
            selectLofi.value = settings.lofi.src;
            lofiAudio.src = settings.lofi.src; 
            isLofiPlaying = settings.lofi.playing;
        }
    }
    iconLofiPlay.innerHTML = isLofiPlaying ? svgPause : svgPlay;
}

function saveSettings() {
    const settings = {
        ch1: { vol: audioControls.ch1.slider.value, src: audioControls.ch1.select.value },
        ch2: { vol: audioControls.ch2.slider.value, src: audioControls.ch2.select.value },
        ch3: { vol: audioControls.ch3.slider.value, src: audioControls.ch3.select.value },
        lofi: { vol: sliderLofi.value, src: selectLofi.value, playing: isLofiPlaying }
    };
    localStorage.setItem('focusSpaceSettings', JSON.stringify(settings));
}

// ==========================================
// --- THEME ENGINE ---
// ==========================================

function updateTheme() {
    if (themes[currentThemeIndex] === 'default') {
        // Instantly hide the image layer completely, revealing the blue body background
        bgTheme.classList.add('hidden');
        bgTheme.removeAttribute('src'); 
    } else {
        // Load the GIF and reveal the layer
        bgTheme.classList.remove('hidden');
        bgTheme.src = themes[currentThemeIndex];
    }
}

// Theme Nav Listeners (Cycles through the array infinitely)
btnNextTheme.addEventListener('click', () => {
    currentThemeIndex = (currentThemeIndex + 1) % themes.length;
    updateTheme();
});

btnPrevTheme.addEventListener('click', () => {
    // Adding themes.length prevents math errors when going backwards past 0
    currentThemeIndex = (currentThemeIndex - 1 + themes.length) % themes.length;
    updateTheme();
});

// ==========================================
// --- AUDIO SYNC ENGINES ---
// ==========================================

let audioCtx;
let masterGainNode;
let isMuted = false;
const audioNodes = {
    ch1: { buffer: null, source: null, gainNode: null },
    ch2: { buffer: null, source: null, gainNode: null },
    ch3: { buffer: null, source: null, gainNode: null }
};

async function initAudio() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGainNode = audioCtx.createGain();
    masterGainNode.gain.value = 1; 
    masterGainNode.connect(audioCtx.destination);

    for (const ch of channels) {
        await loadTrackIntoChannel(ch, audioControls[ch].select.value);
    }
}

async function loadTrackIntoChannel(channel, url) {
    try {
        const response = await fetch(url);
        const arrayBuffer = await response.arrayBuffer();
        const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
        
        audioNodes[channel].buffer = audioBuffer;
        
        if (!audioNodes[channel].gainNode) {
            const gainNode = audioCtx.createGain();
            gainNode.gain.value = audioControls[channel].slider.value / 100; 
            gainNode.connect(masterGainNode);
            audioNodes[channel].gainNode = gainNode;
        }
        
        if (audioNodes[channel].source) {
            audioNodes[channel].source.stop();
            audioNodes[channel].source.disconnect();
        }
        
        const source = audioCtx.createBufferSource();
        source.buffer = audioBuffer;
        source.loop = true;
        source.connect(audioNodes[channel].gainNode);
        source.start(0);
        audioNodes[channel].source = source;
    } catch (error) {
        console.error(`Error loading track for ${channel}:`, error);
    }
}

async function playAllAudio() {
    if (!audioCtx) await initAudio();
    if (audioCtx.state === 'suspended') await audioCtx.resume();
    
    lofiAudio.volume = sliderLofi.value / 100;
    if (isLofiPlaying) {
        lofiAudio.play().catch(e => console.error("Auto-play blocked:", e));
    }
}

function pauseAllAudio() {
    if (audioCtx && audioCtx.state === 'running') audioCtx.suspend();
    lofiAudio.pause(); 
}

// ==========================================
// --- TIMER & AUTO-LOOP LOGIC ---
// ==========================================

let endTime = 0; 

function updateDisplay() {
    const displayTime = Math.max(0, timeLeft); 
    const minutes = Math.floor(displayTime / 60);
    const seconds = displayTime % 60;
    
    const formatted = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    timerDisplay.textContent = formatted;
    document.title = `${formatted} - Focus Space`;
}

function switchMode(mode, isAutoLoop = false) {
    currentMode = mode;
    
    timeLeft = mode === 'focus' ? 25 * 60 : 5 * 60;
    
    if (mode === 'focus') {
        modeFocus.className = "px-6 py-2 rounded-full bg-blue-600 text-white font-medium text-sm transition-colors";
        modeBreak.className = "px-6 py-2 rounded-full text-gray-400 hover:text-white font-medium text-sm transition-colors";
    } else {
        modeBreak.className = "px-6 py-2 rounded-full bg-green-600 text-white font-medium text-sm transition-colors";
        modeFocus.className = "px-6 py-2 rounded-full text-gray-400 hover:text-white font-medium text-sm transition-colors";
    }

    if (!isAutoLoop) {
        clearInterval(timerId);
        isRunning = false;
        pauseAllAudio();
        btnToggle.textContent = `Start ${mode === 'focus' ? 'Focus' : 'Break'}`;
    } else {
        endTime = Date.now() + (timeLeft * 1000);
    }
    
    updateDisplay();
}

function toggleTimer() {
    if (isRunning) {
        clearInterval(timerId);
        isRunning = false;
        btnToggle.textContent = `Start ${currentMode === 'focus' ? 'Focus' : 'Break'}`;
        pauseAllAudio(); 
        
        const remainingMs = endTime - Date.now();
        timeLeft = Math.ceil(remainingMs / 1000);
        updateDisplay();
        
    } else {
        playAllAudio(); 
        isRunning = true;
        btnToggle.textContent = 'Pause';
        
        endTime = Date.now() + (timeLeft * 1000);
        
        timerId = setInterval(() => {
            const remainingMs = endTime - Date.now();
            timeLeft = Math.ceil(remainingMs / 1000);
            updateDisplay();
            
            if (remainingMs <= 0) {
                try {
                    console.log("Triggering Monetag Ad...");
                    const adScript = document.createElement('script');
                    adScript.dataset.zone = '10923496';
                    adScript.src = 'https://n6wxm.com/vignette.min.js';
                    document.body.appendChild(adScript);
                } catch (error) {
                    console.log("Ad blocked by browser/extension.");
                }

                if (currentMode === 'focus') {
                    switchMode('break', true); 
                } else {
                    switchMode('focus', true); 
                }
            }
        }, 250); 
    }
}

// ==========================================
// --- EVENT LISTENERS & UI CACHING ---
// ==========================================

btnToggle.addEventListener('click', toggleTimer);
modeFocus.addEventListener('click', () => switchMode('focus'));
modeBreak.addEventListener('click', () => switchMode('break'));

channels.forEach(ch => {
    audioControls[ch].slider.addEventListener('input', async (e) => {
        if (!audioCtx) await initAudio();
        if (audioCtx.state === 'suspended') await audioCtx.resume();
        const vol = e.target.value;
        audioControls[ch].val.textContent = `${vol}%`; 
        if (audioNodes[ch].gainNode) audioNodes[ch].gainNode.gain.value = vol / 100;
        saveSettings();
    });

    audioControls[ch].select.addEventListener('change', async (e) => {
        if (audioCtx) await loadTrackIntoChannel(ch, e.target.value);
        saveSettings();
    });
});

btnMute.addEventListener('click', async () => {
    if (!audioCtx) await initAudio();
    if (audioCtx.state === 'suspended') await audioCtx.resume();
    isMuted = !isMuted;
    if (isMuted) {
        masterGainNode.gain.value = 0; 
        btnMute.classList.add('text-red-400');
        btnMute.classList.remove('text-gray-400');
    } else {
        masterGainNode.gain.value = 1; 
        btnMute.classList.remove('text-red-400');
        btnMute.classList.add('text-gray-400');
    }
});

sliderLofi.addEventListener('input', (e) => {
    const vol = e.target.value;
    lofiAudio.volume = vol / 100;
    valLofi.textContent = `${vol}%`;
    saveSettings();
});

selectLofi.addEventListener('change', (e) => {
    lofiAudio.src = e.target.value;
    if (isLofiPlaying && isRunning) lofiAudio.play();
    saveSettings();
});

btnLofiToggle.addEventListener('click', () => {
    isLofiPlaying = !isLofiPlaying;
    iconLofiPlay.innerHTML = isLofiPlaying ? svgPause : svgPlay;
    saveSettings();
    
    if (isLofiPlaying) {
        lofiAudio.volume = sliderLofi.value / 100;
        lofiAudio.play();
    } else {
        lofiAudio.pause();
    }
});

// ==========================================
// --- MOBILE SWIPE ENGINE ---
// ==========================================

let touchStartX = 0;
let touchEndX = 0;

function handleSwipeGesture() {
    // How far they have to swipe to trigger it (in pixels)
    const SWIPE_THRESHOLD = 50; 
    
    // Calculate the distance swiped
    const swipeDistance = touchEndX - touchStartX;

    // Swiped Left (Finger moved left, meaning they want the NEXT item)
    if (swipeDistance < -SWIPE_THRESHOLD) {
        currentThemeIndex = (currentThemeIndex + 1) % themes.length;
        updateTheme();
    }
    
    // Swiped Right (Finger moved right, meaning they want the PREV item)
    if (swipeDistance > SWIPE_THRESHOLD) {
        currentThemeIndex = (currentThemeIndex - 1 + themes.length) % themes.length;
        updateTheme();
    }
}

// Listen for the finger touching the screen
document.addEventListener('touchstart', e => {
    touchStartX = e.changedTouches[0].screenX;
}, { passive: true }); // Passive flag makes browser scrolling significantly smoother

// Listen for the finger lifting off the screen
document.addEventListener('touchend', e => {
    touchEndX = e.changedTouches[0].screenX;
    // Don't trigger swipe if they are interacting with sliders or buttons
    if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'SELECT') {
        handleSwipeGesture();
    }
}, { passive: true });

// ==========================================
// --- BOOT UP SEQUENCE ---
// ==========================================

loadSettings(); 
updateDisplay();
updateTheme(); // Force the blue theme to render instantly on boot