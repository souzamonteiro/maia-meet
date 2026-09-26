import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

export async function checkRecording(page) {
    await page.locator('.recording-options > summary').click();
    await page.locator('#recording-source').selectOption('screen');
    await page.click('#btn-toggle-screen');
    await page.waitForFunction(() => document.getElementById('btn-toggle-screen').getAttribute('aria-pressed') === 'true');
    await page.evaluate(() => {
        window.beforeRecording = window.testPeers.map(pc => pc.getSenders().map(s => s.track));
        window.originalDisplayCapture = navigator.mediaDevices.getDisplayMedia;
        navigator.mediaDevices.getDisplayMedia = async options => {
            if (window.rejectRecordingCapture) throw new DOMException('Denied', 'NotAllowedError');
            if (window.delayRecordingCapture) await new Promise(resolve => { window.resolveRecordingCapture = resolve; });
            const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 180;
            const ctx = canvas.getContext('2d');
            const draw = () => { ctx.fillStyle = '#2244ee'; ctx.fillRect(0, 0, 320, 180); };
            draw(); const timer = setInterval(draw, 25);
            const stream = canvas.captureStream(25);
            const track = stream.getVideoTracks()[0]; const originalStop = track.stop.bind(track);
            track.stop = () => { clearInterval(timer); originalStop(); };
            if (options.audio && !window.omitRecordingAudio) {
                const audio = new AudioContext(); const oscillator = audio.createOscillator();
                oscillator.frequency.value = 660; const gain = audio.createGain(); gain.gain.value = .15;
                const destination = audio.createMediaStreamDestination(); oscillator.connect(gain).connect(destination);
                oscillator.start(); void audio.resume(); stream.addTrack(destination.stream.getAudioTracks()[0]);
                const stop = track.stop.bind(track);track.stop = () => { stop(); oscillator.stop(); void audio.close(); };
            }
            window.recordingCapture = stream;
            return stream;
        };
    });
    const start = async () => {
        await page.click('#btn-toggle-record');
        await page.waitForFunction(() => document.getElementById('btn-toggle-record').dataset.recordingState === 'recording');
    };
    const stop = async () => {
        const event = page.waitForEvent('download');
        await page.click('#btn-toggle-record');
        const download = await event;
        await page.waitForFunction(() => document.getElementById('btn-toggle-record').dataset.recordingState === 'idle');
        return download;
    };
    await start();
    assert.equal(await page.locator('#recording-source').isDisabled(), true);
    await page.selectOption('#language', 'pt');
    assert.equal(await page.locator('#btn-toggle-record .button-icon').count(), 1);
    assert.equal(await page.locator('#btn-toggle-record').innerText(), 'Parar gravação');
    await page.waitForTimeout(700);
    const download = await stop();
    assert.match(download.suggestedFilename(), /maia-meet-screen-.*\.(webm|mp4)$/);
    const data = await readFile(await download.path());
    assert.ok(data.length > 1000);
    const decoded = await page.evaluate(async base64 => {
        const blob = new Blob([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], { type: 'video/webm' });
        const url = URL.createObjectURL(blob); const video = document.createElement('video'); video.muted = true;video.src = url;
        await new Promise((resolve,reject) => {video.onloadeddata = resolve;video.onerror = reject;});
        await video.play();await new Promise(resolve => setTimeout(resolve, 100));video.pause();
        const canvas = document.createElement('canvas');canvas.width = canvas.height = 1;
        const ctx = canvas.getContext('2d');ctx.drawImage(video,0,0,1,1);
        const pixel = Array.from(ctx.getImageData(0,0,1,1).data);
        const audio = new AudioContext();const buffer = await audio.decodeAudioData(await blob.arrayBuffer());
        const samples = buffer.getChannelData(0);let cos = 0, sin = 0;
        for(let i=0;i<samples.length;i++) {cos += samples[i]*Math.cos(2*Math.PI*660*i/buffer.sampleRate);sin += samples[i]*Math.sin(2*Math.PI*660*i/buffer.sampleRate);}
        const tone = 2 * Math.hypot(cos,sin) / samples.length;
        URL.revokeObjectURL(url);await audio.close();return {width:video.videoWidth,height:video.videoHeight,pixel,tone};
    }, data.toString('base64'));
    assert.equal(decoded.width,320);assert.equal(decoded.height,180);
    assert.ok(decoded.pixel[2]>200 && decoded.pixel[0]<70,JSON.stringify(decoded));
    assert.ok(decoded.tone>.04, JSON.stringify(decoded));
    assert.ok(await page.evaluate(() => window.recordingCapture.getTracks().every(t=>t.readyState === 'ended') && window.testScreenTrack.readyState === 'live' && window.testPeers.every((pc,i)=>pc.getSenders().every((s,j)=>s.track===window.beforeRecording[i][j] && s.track.readyState==='live'))));

    // Browser capture ending must finalize automatically; missing screen audio is nonfatal.
    await page.evaluate(() => { window.omitRecordingAudio = true; });
    await start();await page.waitForTimeout(200);
    const endedDownload = page.waitForEvent('download');
    await page.evaluate(() => {const track=window.recordingCapture.getVideoTracks()[0];track.stop();track.dispatchEvent(new Event('ended'));});
    await endedDownload;
    await page.waitForFunction(() => document.getElementById('btn-toggle-record').dataset.recordingState==='idle');
    // Permission rejection, then cancellation while the picker is pending.
    await page.evaluate(() => {window.rejectRecordingCapture=true;});
    await page.click('#btn-toggle-record');
    await page.waitForFunction(() => document.getElementById('btn-toggle-record').dataset.recordingState==='idle');
    assert.equal(await page.locator('#recording-source').isDisabled(),false);
    await page.evaluate(() => {window.rejectRecordingCapture=false;window.delayRecordingCapture=true;});
    await page.click('#btn-toggle-record');
    await page.waitForFunction(() => !!window.resolveRecordingCapture);
    await page.click('#btn-toggle-record');
    await page.evaluate(() => window.resolveRecordingCapture());
    await page.waitForFunction(() => window.recordingCapture.getTracks().every(t=>t.readyState==='ended'));
    assert.equal(await page.locator('#btn-toggle-record').getAttribute('aria-pressed'),'false');

    // Native noise suppression changes existing microphone tracks, not peer connections.
    const control = page.locator('#view-room .noise-suppression');
    await control.uncheck();
    await page.waitForFunction(() => !document.querySelector('#view-room .noise-suppression').disabled);
    const noiseOff = await page.evaluate(() => window.testPeers[0].getSenders().find(s=>s.track?.kind==='audio').track.getSettings().noiseSuppression);
    assert.equal(await control.isChecked(), noiseOff);
    if (noiseOff) assert.ok((await page.locator('.toast').allTextContents()).some(text=>text.includes('redução de ruído') || text.includes('dispositivo')));
    else {
        await control.check();
        await page.waitForFunction(() => !document.querySelector('#view-room .noise-suppression').disabled);
        const actual = await page.evaluate(() => window.testPeers[0].getSenders().find(s=>s.track?.kind==='audio').track.getSettings().noiseSuppression);
        assert.equal(await control.isChecked(), actual);
    }
    await page.screenshot({path:'/tmp/maia-meet-recording-options.png',fullPage:true});
    await page.evaluate(() => {navigator.mediaDevices.getDisplayMedia=window.originalDisplayCapture;});
    await page.click('#btn-toggle-screen');
    await page.waitForFunction(() => document.getElementById('btn-toggle-screen').getAttribute('aria-pressed')==='false');
    await page.locator('#recording-source').selectOption('camera');
    await page.locator('.recording-options > summary').click();
    console.log('PASS: screen recording decoded blue frames and 660 Hz screen audio; call/share preserved; ended, denied and pending capture cleanup; native noise suppression',decoded);
}

export async function checkViewerRecording(page) {
    await page.locator('.recording-options > summary').click();
    await page.locator('#recording-source').selectOption('screen');
    await page.click('#btn-toggle-record');
    await page.waitForFunction(() => document.getElementById('btn-toggle-record').dataset.recordingState === 'recording');
    await page.waitForTimeout(200);
    const downloaded = page.waitForEvent('download');
    await page.click('#btn-leave');
    await downloaded;
    await page.waitForFunction(() => document.getElementById('btn-toggle-record').dataset.recordingState === 'idle');
    assert.ok(await page.evaluate(() => window.testScreenTrack.readyState === 'ended'));
    await page.click('#btn-join-lobby');
    await page.click('#btn-join-without-devices');
    await page.waitForFunction(() => document.querySelectorAll('#participants-list li').length === 4);
    const initialViewport = page.viewportSize();
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const bounds = await page.locator('#btn-toggle-record').boundingBox();
    assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= 844);
    await page.setViewportSize(initialViewport);
    console.log('PASS: viewer without camera/mic records screen; leaving finalizes and releases capture; mobile recording controls fit');
}
