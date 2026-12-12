// Serialized into the isolated renderer. A frame is also enough to observe focus, layout and scroll.
export async function waitForRenderer(ready, description, timeout = 5000) {
    const deadline = performance.now() + timeout
    while (!ready()) {
        if (performance.now() >= deadline) throw new Error(`Timed out waiting for ${description}`)
        await new Promise(requestAnimationFrame)
    }
}

export async function resizeToMinimum(window) {
    const [width, height] = window.getMinimumSize()
    window.setContentSize(width, height)
    // Windows can round the content bounds at fractional display scales.
    await window.webContents.executeJavaScript(`(${waitForRenderer})(() =>
        Math.abs(innerWidth - ${width}) <= 2 && Math.abs(innerHeight - ${height}) <= 2,
        'minimum window size')`)
}

export async function waitForDiffLine(window, text) {
    await window.webContents.executeJavaScript(`(${waitForRenderer})(() =>
        Array.from(document.querySelectorAll('.diff-viewer diffs-container')).some(node =>
            Array.from(node.shadowRoot?.querySelectorAll('[data-code] [data-line]') ?? [])
                .some(line => line.textContent.includes(${JSON.stringify(text)}))),
        'the expected line in the structured diff')`)
}
