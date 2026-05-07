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

// Initialize Lo-Fi Audio and set default source immediately
const lofiAudio = new Audio();
lofiAudio.loop = true;
lofiAudio.src = selectLofi.value; 

// Load settings from cache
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
            lofiAudio.src = settings.lofi.src; // Load cached track without resetting time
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
    // 1. Start/Resume Ambient Web Audio
    if (!audioCtx) await initAudio();
    if (audioCtx.state === 'suspended') await audioCtx.resume();
    
    // 2. Start Lo-Fi (We NO LONGER re-assign lofiAudio.src here!)
    lofiAudio.volume = sliderLofi.value / 100;
    if (isLofiPlaying) {
        lofiAudio.play().catch(e => console.error("Auto-play blocked:", e));
    }
}

function pauseAllAudio() {
    if (audioCtx && audioCtx.state === 'running') audioCtx.suspend();
    lofiAudio.pause(); // Standard pause, leaves currentTime exactly where it is
}

// ==========================================
// --- TIMER & AUTO-LOOP LOGIC ---
// ==========================================

let endTime = 0; // NEW: Tracks the exact millisecond the timer should ring

function updateDisplay() {
    // Math.max prevents the UI from showing negative numbers if the tab was asleep
    const displayTime = Math.max(0, timeLeft); 
    const minutes = Math.floor(displayTime / 60);
    const seconds = displayTime % 60;
    
    const formatted = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    timerDisplay.textContent = formatted;
    
    // Bonus: Show the countdown in the browser tab title
    document.title = `${formatted} - Focus Space`;
}

function switchMode(mode, isAutoLoop = false) {
    currentMode = mode;
    
    // Set base time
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
        // IF AUTO-LOOPING: Instantly calculate the new target end time
        endTime = Date.now() + (timeLeft * 1000);
    }
    
    updateDisplay();
}

function toggleTimer() {
    if (isRunning) {
        // --- PAUSE LOGIC ---
        clearInterval(timerId);
        isRunning = false;
        btnToggle.textContent = `Start ${currentMode === 'focus' ? 'Focus' : 'Break'}`;
        pauseAllAudio(); 
        
        // Calculate exactly how many seconds are left right now and save it for Resume
        const remainingMs = endTime - Date.now();
        timeLeft = Math.ceil(remainingMs / 1000);
        updateDisplay();
        
    } else {
        // --- START & RESUME LOGIC ---
        playAllAudio(); 
        isRunning = true;
        btnToggle.textContent = 'Pause';
        
        // Calculate target end time: Right Now + Saved TimeLeft
        endTime = Date.now() + (timeLeft * 1000);
        
        // Run interval faster (250ms) to make the UI feel instantly responsive
        timerId = setInterval(() => {
            // 1. Calculate real-world time difference
            const remainingMs = endTime - Date.now();
            
            // 2. Update the state variable so updateDisplay() works correctly
            timeLeft = Math.ceil(remainingMs / 1000);
            updateDisplay();
            
            // ==========================================
            // --- TIMER HITS ZERO LOGIC ---
            // ==========================================
            if (remainingMs <= 0) {
                
                // 1. TRIGGER MONETAG VIGNETTE AD
                try {
                    console.log("Triggering Monetag Ad...");
                    const adScript = document.createElement('script');
                    adScript.dataset.zone = '10923496';
                    adScript.src = 'https://n6wxm.com/vignette.min.js';
                    document.body.appendChild(adScript);
                } catch (error) {
                    console.log("Ad blocked by browser/extension.");
                }

                // 2. SWAP MODES (Triggers the isAutoLoop flag)
                if (currentMode === 'focus') {
                    switchMode('break', true); 
                } else {
                    switchMode('focus', true); 
                }
            }
        }, 250); 
    }
}

// Event Listeners remain the same
btnToggle.addEventListener('click', toggleTimer);
modeFocus.addEventListener('click', () => switchMode('focus'));
modeBreak.addEventListener('click', () => switchMode('break'));

// ==========================================
// --- EVENT LISTENERS & UI CACHING ---
// ==========================================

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

// Update the source ONLY when the user physically changes the dropdown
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

// Boot Up
loadSettings(); 
updateDisplay();
