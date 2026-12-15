import { createApp } from 'vue'
import atlas from './assets/lake-guide.png?inline'
import './style.css'
import './map.css'
import './library.css'
import './motion.css'
import App from './App.vue'

// Share one inline atlas between dish thumbnails and canvas exports.
const artwork = document.createElement('style')
artwork.textContent = `.dish::before { background-image: url("${atlas}") }`
document.head.append(artwork)
createApp(App).mount('#app')
