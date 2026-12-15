import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { start } from './ui/app';

document.getElementById('ver')!.textContent = 'Version ' + __APP_VERSION__;
start();
registerSW({ immediate: true });
