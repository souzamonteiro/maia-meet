// Small local SVGs; icons supplement text and are hidden from screen readers.
const paths = {
    expand: '<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
    restore: '<path d="M10 4v6H4m16 0h-6V4m0 16v-6h6M4 14h6v6"/>',
    pip: '<rect x="2" y="4" width="20" height="16" rx="2"/><rect x="11" y="11" width="8" height="6" fill="currentColor"/>',
    camera: '<rect x="3" y="6" width="12" height="12" rx="2"/><path d="m15 10 6-3v10l-6-3"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/>',
    screen: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4M7 21h10"/>',
    record: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="1" fill="currentColor"/>',
    chat: '<path d="M21 15a3 3 0 0 1-3 3H8l-5 4V5a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3Z"/>',
    people: '<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M16 4a3 3 0 0 1 0 6M18 14a5 5 0 0 1 4 5v2"/>',
    leave: '<path d="M9 3H3v18h6M9 12h13m-5-5 5 5-5 5"/>',
    join: '<path d="M15 3h6v18h-6M2 12h14m-5-5 5 5-5 5"/>',
    plus: '<path d="M12 4v16M4 12h16"/>',
    back: '<path d="m12 4-8 8 8 8M4 12h17"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
    send: '<path d="m22 2-7 20-4-9-9-4 20-7ZM11 13 22 2"/>',
    play: '<path d="m7 3 14 9-14 9Z"/>'
};
export function setIcon(button, name, off = false) {
    if (!button.querySelector(':scope > .button-label')) {
        const label = document.createElement('span');
        label.className = 'button-label';
        label.append(...button.childNodes);
        button.append(label);
    }
    button.querySelector(':scope > svg')?.remove();
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('focusable', 'false');
    icon.classList.add('button-icon');
    icon.innerHTML = paths[name] + (off ? '<path d="m2 2 20 20"/>' : '');
    button.prepend(icon);
}
export function initializeIcons() {
    const icons = {
        'btn-new-meeting': 'plus', 'btn-join-lobby': 'join', 'btn-back-preview': 'back',
        'btn-join-without-devices': 'join', 'btn-join-room': 'join', 'btn-copy-invite': 'copy',
        'btn-toggle-mic': 'mic', 'btn-toggle-preview-mic': 'mic',
        'btn-toggle-cam': 'camera', 'btn-toggle-preview-cam': 'camera',
        'btn-toggle-screen': 'screen', 'btn-toggle-record': 'record',
        'btn-toggle-participants': 'people', 'btn-toggle-chat': 'chat',
        'btn-leave': 'leave', 'btn-send-chat': 'send'
    };
    for (const [id, name] of Object.entries(icons)) setIcon(document.getElementById(id), name);
}
