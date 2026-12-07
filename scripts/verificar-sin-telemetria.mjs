import { readFileSync } from 'node:fs';

const HERRAMIENTAS = [
  'sentry', 'newrelic', 'datadog', 'opentelemetry', 'applicationinsights', 'mixpanel', 'amplitude',
  'posthog', 'hotjar', 'segment', 'google-analytics', 'gtag', 'firebase/analytics', 'logrocket', 'fullstory',
];
const SCRIPTS_DE_TERCEROS = ['googletagmanager', 'google-analytics', 'hotjar', 'clarity.ms', 'segment.com'];

const paquete = JSON.parse(readFileSync('package.json', 'utf8'));
const dependencias = Object.keys({ ...paquete.dependencies, ...paquete.devDependencies });
const hallazgos = dependencias.filter((d) => HERRAMIENTAS.some((h) => d.toLowerCase().includes(h)));

const indice = readFileSync('src/index.html', 'utf8').toLowerCase();
SCRIPTS_DE_TERCEROS.filter((s) => indice.includes(s)).forEach((s) => hallazgos.push(`src/index.html: ${s}`));

if (hallazgos.length > 0) {
  console.error(`El aviso de privacidad declara que no hay telemetría, pero se encontró: ${hallazgos.join(', ')}.`);
  console.error('Si se incorpora telemetría, hay que normalizar rutas, excluir identificadores y actualizar el aviso.');
  process.exit(1);
}
console.log('Sin telemetría de uso en dependencias ni en index.html.');
