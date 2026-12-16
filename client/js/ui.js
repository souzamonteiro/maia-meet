import { setIcon } from './icons.js';
import { setText, setAttribute, errorMessage } from './i18n.js';

function addVideoControls(tile, video) {
    const controls = document.createElement('div');
    controls.className = 'tile-controls';
    tile.append(controls);
    function button(icon, label) {
        const element = document.createElement('button');
        element.type = 'button';
        setIcon(element, icon);
        setAttribute(element, 'aria-label', label);
        setAttribute(element, 'title', label);
        controls.append(element);
        return element;
    }

    const maximize = button('expand', 'Maximize video');
    maximize.onclick = () => {
        const expanded = tile.classList.toggle('maximized');
        const label = expanded ? 'Restore video' : 'Maximize video';
        setAttribute(maximize, 'aria-label', label);
        setAttribute(maximize, 'title', label);
        setIcon(maximize, expanded ? 'restore' : 'expand');
        maximize.focus();
    };
    tile.addEventListener('keydown', event => {
        if (event.key === 'Escape' && tile.classList.contains('maximized')) maximize.click();
    });

    const standard = document.pictureInPictureEnabled && video.requestPictureInPicture;
    if (!standard && !video.webkitSetPresentationMode) return;
    const pip = button('pip', 'Picture-in-picture');
    const sync = () => {
        const active = standard ? document.pictureInPictureElement === video
            : video.webkitPresentationMode === 'picture-in-picture';
        pip.setAttribute('aria-pressed', String(active));
        pip.disabled = !active && !video.videoWidth;
    };
    for (const event of ['resize', 'loadedmetadata', 'emptied', 'enterpictureinpicture',
        'leavepictureinpicture', 'webkitpresentationmodechanged']) video.addEventListener(event, sync);
    sync();
    pip.onclick = async () => {
        try {
            if (!standard) {
                video.webkitSetPresentationMode(video.webkitPresentationMode === 'picture-in-picture'
                    ? 'inline' : 'picture-in-picture');
            } else if (document.pictureInPictureElement === video) await document.exitPictureInPicture();
            else await video.requestPictureInPicture();
        } catch { UI.showNotification('Picture-in-picture unavailable', 'error'); }
    };
}

export const UI = {
    initializeVideoGrid() {
        const grid = document.getElementById('video-grid');
        const layout = () => {
            const count = grid.childElementCount;
            if (!count || !grid.clientWidth) return;
            const style = getComputedStyle(grid);
            const gap = parseFloat(style.gap);
            const width = grid.clientWidth - 2 * parseFloat(style.paddingLeft);
            const height = grid.clientHeight - 2 * parseFloat(style.paddingTop);
            const limit = Math.max(1, Math.floor((width + gap) / (148 + gap)));
            let columns = 1;
            let best = -Infinity;
            // Prefer fully visible rows, then the largest uncropped 16:9 image.
            for (let n = 1; n <= Math.min(count, limit); n++) {
                const rows = Math.ceil(count / n);
                const w = (width + gap) / n - gap;
                const h = (height + gap) / rows - gap;
                const score = h >= 112 ? Math.min(w, h * 16 / 9) : -rows;
                if (score > best || (score === best && score < 0)) {
                    best = score;
                    columns = n;
                }
            }
            grid.style.setProperty('--columns', columns);
        };
        new ResizeObserver(layout).observe(grid);
        new MutationObserver(layout).observe(grid, { childList: true });
    },

    showView(viewId) {
        document.querySelectorAll('.view').forEach(el => el.classList.remove('active'));
        document.getElementById(`view-${viewId}`).classList.add('active');
    },

    createVideoTile(participantId, displayName, stream, isLocal = false) {
        const grid = document.getElementById('video-grid');
        
        const tile = document.createElement('div');
        tile.className = 'video-tile';
        tile.tabIndex = -1;
        if (isLocal) tile.classList.add('local');
        tile.id = `tile-${participantId}`;

        const video = document.createElement('video');
        video.autoplay = true;
        video.playsInline = true;
        if (isLocal) video.muted = true;
        if (stream) {
            video.srcObject = stream;
        }

        const nameLabel = document.createElement('div');
        nameLabel.className = 'participant-name';
        if (isLocal) setText(nameLabel, '{name} (You)', { name: displayName || participantId });
        else if (displayName) nameLabel.textContent = displayName;
        else setText(nameLabel, 'Participant');

        tile.appendChild(video);
        if (!isLocal) {
            const play = document.createElement('button');
            play.className = 'media-play';
            setText(play, 'Play audio and video');
            setIcon(play, 'play');
            play.hidden = true;
            const startPlayback = () => video.play().catch(() => { play.hidden = false; });
            video.addEventListener('loadedmetadata', startPlayback);
            video.addEventListener('play', () => { play.hidden = true; });
            play.addEventListener('click', startPlayback);
            tile.appendChild(play);
        }
        tile.appendChild(nameLabel);
        addVideoControls(tile, video);
        grid.appendChild(tile);

        return tile;
    },

    removeVideoTile(participantId) {
        const tile = document.getElementById(`tile-${participantId}`);
        if (tile) {
            tile.remove();
        }
    },

    updateVideoTile(participantId, stream) {
        const tile = document.getElementById(`tile-${participantId}`);
        if (tile) {
            const video = tile.querySelector('video');
            if (video) {
                video.srcObject = stream;
            }
        }
    },

    setActiveSpeaker(participantId) {
        document.querySelectorAll('.video-tile').forEach(t => t.classList.remove('active-speaker'));
        if (participantId) {
            const tile = document.getElementById(`tile-${participantId}`);
            if (tile) {
                tile.classList.add('active-speaker');
            }
        }
    },

    showNotification(text, type = 'info', params = {}) {
        const container = document.getElementById('notifications');
        const toast = document.createElement('div');
        toast.className = 'toast';
        setText(toast, text, params);
        if (type === 'error') {
            toast.style.borderColor = 'var(--danger)';
            toast.style.color = 'var(--danger)';
        } else if (type === 'success') {
            toast.style.borderColor = 'var(--success)';
            toast.style.color = 'var(--success)';
        }

        container.appendChild(toast);
        setTimeout(() => {
            toast.remove();
        }, 3000);
    },

    showError(error) {
        const { source, params } = errorMessage(error);
        this.showNotification(source, 'error', params);
    },

    setScreenSharing(sharing) {
        const button = document.getElementById('btn-toggle-screen');
        const label = sharing ? 'Stop sharing' : 'Share screen';
        setText(button, label);
        setAttribute(button, 'aria-label', label);
        button.setAttribute('aria-pressed', String(sharing));
        setIcon(button, sharing ? 'stop' : 'screen');
    },

    setMuted(muted) {
        const btn = document.getElementById('btn-toggle-mic');
        const previewBtn = document.getElementById('btn-toggle-preview-mic');
        btn.setAttribute('aria-pressed', String(muted));
        previewBtn.setAttribute('aria-pressed', String(muted));
        setIcon(btn, 'mic', muted);
        setIcon(previewBtn, 'mic', muted);
        setAttribute(btn, 'aria-label', muted ? 'Unmute microphone' : 'Mute microphone');
        if (muted) {
            btn.classList.add('muted');
            setText(btn, 'Unmute');
            previewBtn.classList.add('muted');
            setText(previewBtn, 'Unmute microphone');
        } else {
            btn.classList.remove('muted');
            setText(btn, 'Microphone');
            previewBtn.classList.remove('muted');
            setText(previewBtn, 'Mute microphone');
        }
    },

    setCameraEnabled(enabled) {
        const btn = document.getElementById('btn-toggle-cam');
        const previewBtn = document.getElementById('btn-toggle-preview-cam');
        btn.setAttribute('aria-pressed', String(!enabled));
        previewBtn.setAttribute('aria-pressed', String(!enabled));
        setIcon(btn, 'camera', !enabled);
        setIcon(previewBtn, 'camera', !enabled);
        setAttribute(btn, 'aria-label', enabled ? 'Turn camera off' : 'Turn camera on');
        if (!enabled) {
            btn.classList.add('muted');
            setText(btn, 'Camera off');
            previewBtn.classList.add('muted');
            setText(previewBtn, 'Turn camera on');
        } else {
            btn.classList.remove('muted');
            setText(btn, 'Camera');
            previewBtn.classList.remove('muted');
            setText(previewBtn, 'Turn camera off');
        }
    },

    setRecording(state = 'idle') {
        const btn = document.getElementById('btn-toggle-record');
        const source = document.getElementById('recording-source');
        const active = state !== 'idle';
        btn.dataset.recordingState = state;
        const label = state === 'starting' ? 'Cancel recording request' : state === 'stopping' ? 'Saving recording…' : state === 'recording' ? 'Stop recording' : source.value === 'screen' ? 'Record screen' : 'Record camera';
        setText(btn, label);
        setAttribute(btn, 'aria-label', label);
        btn.setAttribute('aria-pressed', String(active));
        btn.disabled = state === 'stopping';
        btn.classList.toggle('recording', active);
        source.disabled = active;
        document.getElementById('recording-display-audio').disabled = active || source.value !== 'screen';
        setIcon(btn, active ? 'stop' : source.value === 'screen' ? 'screen' : 'record');
    },

    populateDeviceSelectors(cameras, microphones) {
        const camSelect = document.getElementById('camera-select');
        const micSelect = document.getElementById('mic-select');
        
        camSelect.innerHTML = '';
        cameras.forEach(cam => {
            const opt = document.createElement('option');
            opt.value = cam.deviceId;
            if (cam.label) opt.textContent = cam.label;
            else setText(opt, 'Camera {number}', { number: camSelect.length + 1 });
            camSelect.appendChild(opt);
        });

        micSelect.innerHTML = '';
        microphones.forEach(mic => {
            const opt = document.createElement('option');
            opt.value = mic.deviceId;
            if (mic.label) opt.textContent = mic.label;
            else setText(opt, 'Microphone {number}', { number: micSelect.length + 1 });
            micSelect.appendChild(opt);
        });
    },

    getSelectedCamera() {
        return document.getElementById('camera-select').value;
    },

    getSelectedMic() {
        return document.getElementById('mic-select').value;
    },
    
    updateParticipantsList(participants, localId) {
        const list = document.getElementById('participants-list');
        list.innerHTML = '';
        participants.forEach(p => {
            const li = document.createElement('li');
            const jump = document.createElement('button');
            jump.textContent = p.displayName || p.id;
            jump.onclick = () => {
                const tile = document.getElementById('tile-' + (p.id === localId ? 'local' : p.id));
                if (!tile) return;
                tile.focus({ preventScroll: true });
                tile.scrollIntoView({ block: 'center', inline: 'nearest' });
            };
            li.append(jump);
            li.style.borderBottom = '1px solid var(--border)';
            list.appendChild(li);
        });
    },
    
    togglePanel(panelId) {
        const sidebar = document.getElementById('sidebar-panel');
        const panels = document.querySelectorAll('.panel');
        
        const targetPanel = document.getElementById(panelId);
        
        if (sidebar.classList.contains('open') && targetPanel.classList.contains('active')) {
            // Close if clicking same panel
            sidebar.classList.remove('open');
            targetPanel.classList.remove('active');
        } else {
            panels.forEach(p => p.classList.remove('active'));
            targetPanel.classList.add('active');
            sidebar.classList.add('open');
        }
    }
};
