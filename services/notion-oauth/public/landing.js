const root = document.documentElement
const clock = document.querySelector('.sky-clock')
const time = clock.querySelector('time')
const phaseLabel = document.querySelector('#sky-phase')
const capture = document.querySelector('.capture-link')
const picture = document.querySelector('#hub-picture').content.querySelector('picture')
const narrowSource = picture.querySelector('source')
const screenshot = picture.querySelector('img')
let minuteTimer

// Match the desktop Hub's local wall-time cutoffs in header-sky-palette.ts.
function skyPhase(hour) {
    if (hour < 5 || hour >= 21) return 'night'
    if (hour < 8) return 'dawn'
    if (hour < 17) return 'day'
    return 'dusk'
}

function updateClock() {
    clearTimeout(minuteTimer)
    const now = new Date()
    const hour = now.getHours()
    const digits = String(hour).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0')
    time.dateTime = digits
    time.textContent = digits

    const phase = skyPhase(hour)
    if (root.dataset.phase !== phase) {
        const base = 'assets/hub/' + phase
        root.dataset.phase = phase
        phaseLabel.textContent = phase[0].toUpperCase() + phase.slice(1)
        narrowSource.srcset = base + '-narrow.webp'
        screenshot.src = base + '.webp'
        capture.href = base + '.webp'
    }
    clock.hidden = false
    if (!document.hidden) minuteTimer = setTimeout(updateClock, 60000 - (now.getTime() % 60000))
}

updateClock()
capture.append(picture)
window.addEventListener('pageshow', updateClock)
document.addEventListener('visibilitychange', updateClock)
