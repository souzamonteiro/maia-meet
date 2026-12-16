import { LocalRecording } from './recording.js';
import { initializeIcons } from './icons.js';
import { initializeLanguage, setText } from './i18n.js';
import { signalingUrl } from './config.js';
import { SignalingClient } from './signaling.js';
import { DeviceManager } from './devices.js';
import { WebRtcSession } from './webrtc.js';
import { RoomState } from './room.js';
import { UI } from './ui.js';
import { ChatManager } from './chat.js';

let signaling;
let devices;
let webrtc;
let room;
let chat;

let currentDisplayName = '';
let currentRoomId = '';
let isMuted = false;
let isVideoEnabled = true;
const recording = new LocalRecording();

// Initialize app
async function init() {
    initializeLanguage(document.getElementById('app'));
    initializeIcons();
    UI.initializeVideoGrid();
    recording.onState = state => UI.setRecording(state);
    recording.onError = error => UI.showError(error);
    UI.setRecording();
    devices = new DeviceManager();
    room = new RoomState();
    chat = new ChatManager();
    const noiseControls = [...document.querySelectorAll('.noise-suppression')];
    const supported = !!navigator.mediaDevices?.getSupportedConstraints().noiseSuppression;
    for (const input of noiseControls) {
        input.disabled = !supported;
        input.checked = supported;
        input.onchange = async () => {
            noiseControls.forEach(control => { control.disabled = true; });
            try { await devices.setNoiseSuppression(input.checked); }
            catch (error) { UI.showError(error); }
            finally { noiseControls.forEach(control => { control.checked = devices.noiseSuppression; control.disabled = !supported; }); }
        };
    }
    if (!supported) document.querySelectorAll('.noise-hint').forEach(el => setText(el, 'Noise reduction is not supported by this browser.'));
    document.getElementById('recording-source').onchange = () => UI.setRecording();

    const invitedRoom = new URL(location.href).searchParams.get('room') || '';
    document.getElementById('room-id').value = invitedRoom;
    if (invitedRoom) {
        document.getElementById('btn-new-meeting').hidden = true;
        setText(document.getElementById('lobby-description'), 'Join meeting {room}. Enter your name below.', { room: invitedRoom });
    }
    document.getElementById('btn-join-without-devices').addEventListener('click', () => {
        devices.stopLocalPreview();
        onJoinRoom();
    });
    document.getElementById('btn-copy-invite').addEventListener('click', async () => {
        const input = document.getElementById('meeting-link');
        try { await navigator.clipboard.writeText(input.value); UI.showNotification('Invitation link copied'); }
        catch { input.focus(); input.select(); UI.showNotification('Copy the selected invitation link'); }
    });

    // Lobby events
    document.getElementById('btn-new-meeting').addEventListener('click', onNewMeeting);
    document.getElementById('btn-join-lobby').addEventListener('click', onJoinLobbyClick);

    // Preview events
    document.getElementById('btn-back-preview').addEventListener('click', () => {
        devices.stopLocalPreview();
        UI.showView('lobby');
    });
    document.getElementById('btn-join-room').addEventListener('click', onJoinRoom);
    document.getElementById('btn-toggle-preview-mic').addEventListener('click', toggleMute);
    document.getElementById('btn-toggle-preview-cam').addEventListener('click', toggleVideo);

    document.getElementById('camera-select').addEventListener('change', async (e) => {
        try {
            await devices.setCamera(e.target.value);
            devices.setVideoEnabled(isVideoEnabled);
        } catch (error) { UI.showError(error); }
    });
    document.getElementById('mic-select').addEventListener('change', async (e) => {
        try {
            await devices.setMicrophone(e.target.value);
            devices.setAudioMuted(isMuted);
        } catch (error) { UI.showError(error); }
    });

    // Room toolbar events
    document.getElementById('btn-toggle-mic').addEventListener('click', toggleMute);
    document.getElementById('btn-toggle-cam').addEventListener('click', toggleVideo);
    document.getElementById('btn-leave').addEventListener('click', leaveRoom);

    document.getElementById('btn-toggle-chat').addEventListener('click', () => UI.togglePanel('chat-panel'));
    document.getElementById('btn-toggle-participants').addEventListener('click', () => UI.togglePanel('participants-panel'));

    document.getElementById('btn-toggle-screen').addEventListener('click', toggleScreenShare);
    document.getElementById('btn-toggle-record').addEventListener('click', toggleRecording);

    // Chat events
    document.getElementById('btn-send-chat').addEventListener('click', sendChat);
    document.getElementById('chat-input').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendChat();
    });

    // Room state events
    room.on('participantAdded', participant => {
        if (participant.id !== room.localParticipantId && !document.getElementById(`tile-${participant.id}`)) {
            UI.createVideoTile(participant.id, participant.displayName, null);
        }
        UI.updateParticipantsList(room.getAllParticipants(), room.localParticipantId);
    });
    room.on('participantRemoved', (id) => {
        UI.removeVideoTile(id);
        UI.updateParticipantsList(room.getAllParticipants(), room.localParticipantId);
    });
}

function generateRoomId() {
    return crypto.randomUUID().replaceAll('-', '').slice(0, 16);
}

async function onNewMeeting() {
    const name = document.getElementById('display-name').value.trim();
    if (!name) return UI.showNotification('Please enter a display name', 'error');

    const roomId = generateRoomId();
    document.getElementById('room-id').value = roomId;

    await setupPreview(name, roomId);
}

async function onJoinLobbyClick() {
    const name = document.getElementById('display-name').value.trim();
    let roomId = document.getElementById('room-id').value.trim();
    if (/^https?:\/\//.test(roomId)) {
        try { roomId = new URL(roomId).searchParams.get('room') || ''; } catch { roomId = ''; }
    }

    if (!name) return UI.showNotification('Please enter a display name', 'error');
    if (!roomId) return UI.showNotification('Please enter a room ID', 'error');

    await setupPreview(name, roomId);
}

async function setupPreview(name, roomId) {
    if (!/^[a-zA-Z0-9]{3,32}$/.test(roomId)) return UI.showNotification('Room ID must contain 3–32 letters or numbers', 'error');
    if (!window.isSecureContext || !navigator.mediaDevices) return UI.showNotification('Use HTTPS (or localhost) to access the camera and microphone', 'error');
    currentDisplayName = name;
    currentRoomId = roomId;

    UI.showView('preview');
    const invite = new URL(location.href);
    invite.searchParams.set('room', currentRoomId);
    history.replaceState(null, '', invite);
    document.getElementById('meeting-link').value = invite.href;
    document.getElementById('meeting-room-id').textContent = currentRoomId;
    const previewControls = document.querySelectorAll('#btn-join-room, #btn-toggle-preview-mic, #btn-toggle-preview-cam');
    previewControls.forEach(button => button.disabled = false);
    setText(document.getElementById('device-status'), 'Camera and microphone are optional. You can join while permission is pending.');

    if (document.getElementById('join-as-viewer').checked) {
        devices.stopLocalPreview();
        isMuted = true;
        isVideoEnabled = false;
        UI.setMuted(true);
        UI.setCameraEnabled(false);
        setText(document.getElementById('device-status'), 'You will join without camera or microphone. You can enable them during the meeting.');
        return;
    }
    try {
        previewControls.forEach(button => button.disabled = true);
        const stream = await devices.getLocalStream();
        if (!stream) return;
        previewControls.forEach(button => button.disabled = false);
        if (!document.getElementById('view-preview').classList.contains('active')) return;
        isMuted = !devices.localStream.getAudioTracks().length;
        isVideoEnabled = !!devices.localStream.getVideoTracks().length;
        UI.setMuted(isMuted);
        UI.setCameraEnabled(isVideoEnabled);
        setText(document.getElementById('device-status'), 'You can join with the available devices, or without camera and microphone.');
        devices.setAudioMuted(isMuted);
        devices.setVideoEnabled(isVideoEnabled);
        if (!stream.getTracks().length) setText(document.getElementById('device-status'), 'Devices unavailable. You can still join and watch the meeting.');
        const { cameras, microphones } = await devices.enumerateDevices();
        UI.populateDeviceSelectors(cameras, microphones);

        devices.startLocalPreview(document.getElementById('local-preview-video'));

        // Update audio level
        const updateAudio = () => {
            const level = devices.getAudioLevel();
            document.getElementById('audio-level-bar').style.height = `${level}%`;
            devices.animationFrameId = requestAnimationFrame(updateAudio);
        };
        updateAudio();

    } catch (err) {
        previewControls.forEach(button => button.disabled = false);
        setText(document.getElementById('device-status'), 'Devices unavailable. You can still join and watch the meeting.');
    }
}

async function toggleMute() {
    try {
        let track = devices.localStream.getAudioTracks()[0];
        if (!track) {
            track = await devices.acquireTrack('audio');
            if (webrtc) await webrtc.replaceTrack(null, track);
            isMuted = false;
        } else isMuted = !isMuted;
        devices.setAudioMuted(isMuted);
        UI.setMuted(isMuted);
    } catch { UI.showNotification('Microphone unavailable. You can continue listening.', 'error'); }
}

async function toggleVideo() {
    try {
        let track = devices.localStream.getVideoTracks()[0];
        if (!track) {
            track = await devices.acquireTrack('video');
            if (webrtc && !devices.screenStream) await webrtc.replaceTrack(null, track);
            isVideoEnabled = true;
        } else isVideoEnabled = !isVideoEnabled;
        devices.setVideoEnabled(isVideoEnabled);
        UI.setCameraEnabled(isVideoEnabled);
        document.getElementById('local-preview-video').srcObject = devices.localStream;
    } catch { UI.showNotification('Camera unavailable. You can continue watching.', 'error'); }
}

async function onJoinRoom() {
    devices.cancelPendingCapture();
    isMuted = !devices.localStream.getAudioTracks().some(t => t.enabled);
    isVideoEnabled = devices.localStream.getVideoTracks().some(t => t.enabled);
    UI.setMuted(isMuted);
    UI.setCameraEnabled(isVideoEnabled);
    if (devices.animationFrameId) cancelAnimationFrame(devices.animationFrameId);
    document.getElementById('local-preview-video').srcObject = null;
    UI.showView('room');
    UI.createVideoTile('local', currentDisplayName, devices.localStream, true);
    signaling = new SignalingClient(signalingUrl);
    setupSignalingHandlers();
    try {
        await signaling.connect();
        const res = await signaling.sendRequest('room.join', {
            roomId: currentRoomId, displayName: currentDisplayName
        });
        room.setLocalInfo(currentRoomId, res.participantId);
        res.participants.forEach(p => room.addParticipant(p));
        webrtc = new WebRtcSession(signaling, res.rtcConfig);
        webrtc.onError = error => UI.showError(error);
        webrtc.onRemoteTrack = (track, stream, id) => {
            if (!document.getElementById(`tile-${id}`)) {
                UI.createVideoTile(id, room.getParticipant(id)?.displayName, stream);
            } else UI.updateVideoTile(id, stream);
        };
        // Separate stream container preserves the camera track while sharing a screen.
        await webrtc.start(new MediaStream(devices.localStream.getTracks()),
            res.participants.filter(p => p.id !== res.participantId));
        const url = new URL(location.href);
        url.searchParams.set('room', currentRoomId);
        history.replaceState(null, '', url);
        UI.showNotification('Joined room {room}. Share this page URL to invite people.', 'success', { room: currentRoomId });
    } catch (err) {
        UI.showError(err);
        leaveRoom();
    }
}

function setupSignalingHandlers() {
    signaling.on('participant.joined', ({ participant }) => {
        room.addParticipant(participant);
        UI.showNotification('{name} joined', 'info', { name: participant.displayName });
    });
    signaling.on('participant.left', ({ participantId }) => {
        webrtc?.removePeer(participantId);
        room.removeParticipant(participantId);
    });
    signaling.on('chat.message', payload => chat.appendMessage(payload));
    signaling.on('error', payload => UI.showError(payload.message));
    signaling.on('disconnected', () => {
        leaveRoom();
        UI.showNotification('Connection lost. Join the meeting again.', 'error');
    });
}

async function stopScreenShare() {
    const screenTrack = devices.screenStream?.getVideoTracks()[0];
    if (!screenTrack) return;
    screenTrack.onended = null;
    await webrtc.replaceTrack(screenTrack, devices.localStream.getVideoTracks()[0]);
    devices.stopScreenShare();
    UI.updateVideoTile('local', devices.localStream);
    UI.setScreenSharing(false);
}

async function toggleScreenShare() {
    try {
        if (devices.screenStream) { await stopScreenShare(); return; }
        const stream = await devices.startScreenShare();
        if (!stream) return;
        const screenTrack = stream.getVideoTracks()[0];
        await webrtc.replaceTrack(devices.localStream.getVideoTracks()[0], screenTrack);
        UI.updateVideoTile('local', stream);
        UI.setScreenSharing(true);
        screenTrack.onended = () => stopScreenShare().catch(error => UI.showError(error));
    } catch (error) { UI.showError(error); }
}

async function toggleRecording() {
    if (recording.session) { recording.stop(); return; }
    try {
        const source = document.getElementById('recording-source').value;
        const result = await recording.start(source, devices.localStream, document.getElementById('recording-display-audio').checked);
        if (result) {
            UI.showNotification('Recording started', 'info');
            if (source === 'screen' && document.getElementById('recording-display-audio').checked && !result.hasDisplayAudio)
                UI.showNotification('Screen audio was not provided. Only your available microphone will be recorded.');
        }
    } catch (error) { UI.showError(error); }
}

function sendChat() {
    const input = document.getElementById('chat-input');
    const text = input.value.trim();
    if (!text || !signaling) return;

    signaling.send('chat.send', { text });

    input.value = '';
}

function leaveRoom() {
    if (webrtc) webrtc.close();
    webrtc = null;
    if (signaling) signaling.disconnect();
    recording.stop();
    devices.stopLocalPreview();
    devices.stopScreenShare();

    room.clear();
    UI.updateParticipantsList([]);
    chat.clear();
    document.getElementById('video-grid').innerHTML = '';

    UI.showView('lobby');

    // reset state
    isMuted = false;
    isVideoEnabled = true;
    UI.setMuted(false);
    UI.setCameraEnabled(true);
    UI.setRecording(recording.session ? 'stopping' : 'idle');
    UI.setScreenSharing(false);
}

// Start
document.addEventListener('DOMContentLoaded', init);
