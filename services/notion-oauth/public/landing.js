const root = document.documentElement
const clock = document.querySelector('.sky-clock')
const time = clock.querySelector('time')
const [hours, minutes] = time.children
const screenshot = document.querySelector('#hub-image').content.querySelector('img')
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
    hours.textContent = String(hour).padStart(2, '0')
    minutes.textContent = String(now.getMinutes()).padStart(2, '0')
    time.dateTime = time.textContent

    const phase = skyPhase(hour)
    if (root.dataset.phase !== phase) {
        root.dataset.phase = phase
        screenshot.src = 'assets/hub/' + phase + '.webp'
    }
    clock.hidden = false
    if (!document.hidden) minuteTimer = setTimeout(updateClock, 60000 - (now.getTime() % 60000))
}

updateClock()
document.querySelector('.hub').append(screenshot)
window.addEventListener('pageshow', updateClock)
document.addEventListener('visibilitychange', updateClock)
