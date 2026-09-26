// Recording owns display capture and its audio graph, never the call's tracks.
export class LocalRecording {
    constructor() {
        this.session = null;
        this.onState = () => {};
        this.onError = () => {};
        this.onSave = (blob, name) => {
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = name;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        };
    }

    async start(source, localStream, includeDisplayAudio = true) {
        if (this.session) return;
        if (typeof MediaRecorder === 'undefined') throw new Error('Recording is not supported by this browser.');
        const session = { source, owned: [], nodes: [], chunks: [], cancelled: false };
        this.session = session;
        this.onState('starting');
        try {
            let video;
            const audio = localStream.getAudioTracks().filter(track => track.readyState === 'live');
            if (source === 'screen') {
                if (!navigator.mediaDevices.getDisplayMedia) throw new Error('Screen recording is not supported by this browser.');
                const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: includeDisplayAudio });
                session.owned.push(...display.getTracks());
                video = display.getVideoTracks()[0];
                audio.push(...display.getAudioTracks());
                session.hasDisplayAudio = display.getAudioTracks().length > 0;
            } else {
                video = localStream.getVideoTracks().find(track => track.readyState === 'live' && track.enabled);
                if (!video) throw new Error('Enable your camera before recording it.');
            }
            if (session.cancelled) { this.cleanup(session); return; }
            if (!video || video.readyState !== 'live') throw new Error('The recording source is no longer available.');
            const tracks = [video];
            if (audio.length > 1) {
                session.context = new AudioContext();
                await session.context.resume();
                if (session.cancelled) { this.cleanup(session); return; }
                const destination = session.context.createMediaStreamDestination();
                // Fixed sources keep the recorder's track set stable. Microphone mute still applies.
                for (const track of audio) {
                    const node = session.context.createMediaStreamSource(new MediaStream([track]));
                    node.connect(destination);
                    session.nodes.push(node);
                }
                session.owned.push(...destination.stream.getTracks());
                tracks.push(...destination.stream.getAudioTracks());
            } else tracks.push(...audio);
            const mimeType = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(type => MediaRecorder.isTypeSupported(type));
            const recorder = new MediaRecorder(new MediaStream(tracks), mimeType ? { mimeType } : undefined);
            session.recorder = recorder;
            session.video = video;
            session.ended = () => this.stop();
            video.addEventListener('ended', session.ended);
            recorder.ondataavailable = event => { if (event.data.size) session.chunks.push(event.data); };
            recorder.onerror = event => { this.onError(event.error || new Error('Recording failed.')); this.stop(); };
            recorder.onstop = () => {
                const type = recorder.mimeType || session.chunks[0]?.type || 'video/webm';
                const blob = new Blob(session.chunks, { type });
                this.cleanup(session);
                if (this.session === session) { this.session = null; this.onState('idle'); }
                if (blob.size) this.onSave(blob, `maia-meet-${source}-${Date.now()}.${type.includes('mp4') ? 'mp4' : 'webm'}`);
            };
            recorder.start(1000);
            this.onState('recording');
            return { hasDisplayAudio: session.hasDisplayAudio };
        } catch (error) {
            this.cleanup(session);
            if (this.session === session) { this.session = null; this.onState('idle'); }
            if (!session.cancelled) throw error;
        }
    }

    stop() {
        const session = this.session;
        if (!session) return;
        session.cancelled = true;
        if (session.recorder) {
            this.onState('stopping');
            if (session.recorder.state !== 'inactive') session.recorder.stop();
        } else {
            this.cleanup(session);
            this.session = null;
            this.onState('idle');
        }
    }

    cleanup(session) {
        session.video?.removeEventListener('ended', session.ended);
        session.owned.splice(0).forEach(track => track.stop());
        session.nodes.splice(0).forEach(node => node.disconnect());
        if (session.context) { void session.context.close(); session.context = null; }
    }
}
