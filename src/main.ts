import { createApp } from 'vue'
import atlas from './assets/lake-guide.png?inline'
import './style.css'
import './motion.css'
import App from './App.vue'

// Share one inline atlas between map markers, the guide and canvas exports.
const artwork = document.createElement('style')
artwork.textContent = `.landscape, .dish::before, .scenic i { background-image: url("${atlas}") }`
document.head.append(artwork)
createApp(App).mount('#app')
