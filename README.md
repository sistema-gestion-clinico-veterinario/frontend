# VetSoft · Aplicación web (front-end)

Aplicación de una sola página (SPA) del sistema de gestión clínica veterinaria. Consume la API REST del repositorio `backend` bajo `/api/v1`.

| Componente | Versión |
|---|---|
| Angular (componentes independientes, señales, `OnPush`) | 21 |
| PrimeNG / PrimeIcons | 21 / 7 |
| Tailwind CSS | 3 |
| Estado | `@ngrx/signals` |
| Pruebas | Karma + Jasmine (Chrome sin cabeza) |
| Node.js | 22.12 o superior de la serie 22 (la que usan la CI y el Dockerfile) o 20.19 o superior; ambas traen npm 10 |

## Índice

1. [Requisitos previos](#1-requisitos-previos)
2. [Obtener el código e instalar dependencias](#2-obtener-el-código-e-instalar-dependencias)
3. [Configuración](#3-configuración)
4. [Ejecutar en desarrollo](#4-ejecutar-en-desarrollo)
5. [Compilar](#5-compilar)
6. [Pruebas](#6-pruebas)
7. [Despliegue](#7-despliegue)
8. [Solución de problemas](#8-solución-de-problemas)

Los comandos se dan para **bash** y **PowerShell**; funcionan igual salvo donde se indica.

## 1. Requisitos previos

| Herramienta | Para qué | Cómo comprobarla |
|---|---|---|
| Node.js (ver tabla de versiones) con **npm 10** | instalar, compilar y servir | `node -v` y `npm -v` (debe empezar por `10.`) |
| Git | obtener el código | `git --version` |
| Google Chrome o Chromium | ejecutar las pruebas | abrir `chrome://version` |
| La API (`backend`) en marcha | trabajar con datos reales | [guía del back-end](https://github.com/sistema-gestion-clinico-veterinario/backend#readme) |
| Python 3.9 o superior (opcional) | solo para regenerar el subconjunto de íconos: `pip install -r scripts/requirements-icons.txt` y `npm run icons:generate` | `python --version` |

La instalación del back-end (base de datos, claves y primer administrador) debe estar hecha antes de trabajar con datos propios: sin ella el front muestra la pantalla de acceso pero no puede iniciar sesión.

## 2. Obtener el código e instalar dependencias

```bash
git clone https://github.com/sistema-gestion-clinico-veterinario/frontend.git
cd frontend
npm ci
```

`npm ci` instala exactamente las versiones de `package-lock.json` (tarda cerca de un minuto). Use `npm ci` y no `npm install`, para que la instalación sea reproducible.

`package-lock.json` está generado con npm 10. Con npm 11 (el que trae Node 24) `npm ci` falla porque resuelve distinto la dependencia `minimatch`. Si ya tiene Node 24, use `npx npm@10 ci` o instale Node 22.

## 3. Configuración

El front **no usa variables de entorno ni archivos `.env`**. La dirección de la API se define en dos lugares que deben apuntar al mismo destino:

| Archivo | Qué define |
|---|---|
| `src/environments/environment*.ts` | `apiUrl` (siempre `/api/v1`, ruta relativa), `wsApiUrl` (WebSocket de tiempo real) y `googleRedirectUri` (retorno de «Continuar con Google») |
| `proxy*.conf.json` | a qué servidor reenvía el servidor de desarrollo las llamadas a `/api/v1` |

Hay cuatro configuraciones de compilación (`angular.json`):

| Configuración | Entorno | Uso |
|---|---|---|
| `production` (por defecto en `build`) | `environment.prod.ts` | despliegue; apunta a la API de producción |
| `development` (por defecto en `serve`) | `environment.ts` | desarrollo contra la API desplegada |
| `e2e` | `environment.e2e.ts` | **desarrollo contra una API local** en `127.0.0.1:8080` |
| `measurement` | `environment.measurement.ts` | escenarios de medición de consumo (ver `Dockerfile.measurement`) |

> **Cuidado:** `npm start` usa `proxy.conf.json`, que apunta a la **API de producción**. Con él, lo que haga en la pantalla afecta datos reales. Para desarrollar contra su propia instalación local use `npm run start:e2e` (paso 4).

La API debe permitir el origen del front: el valor por defecto de `CORS_ALLOWED_ORIGINS` del back-end ya incluye `http://localhost:4200` y `http://127.0.0.1:4200`.

### 3.1 Cambiar la dirección de la API

Si la API cambia de dominio, actualice **todos** estos puntos (el repositorio no centraliza la dirección):

1. `proxy.conf.json`: `target`.
2. `src/environments/environment.ts` y `environment.prod.ts`: `wsApiUrl` y `googleRedirectUri`.
3. `vercel.json`: `rewrites[0].destination` y las directivas `connect-src` de la cabecera `Content-Security-Policy` (`https://` y `wss://` del nuevo dominio). Si falta este paso, el navegador bloquea la conexión por la política de seguridad.
4. En el back-end: `CORS_ALLOWED_ORIGINS`, `APP_URL` y, si usa Google, `GOOGLE_REDIRECT_URI`.

## 4. Ejecutar en desarrollo

Contra una API local en `http://127.0.0.1:8080` (la del back-end, ya iniciada):

```bash
npm run start:e2e
```

Abre el servidor en **http://127.0.0.1:4200** (use esta dirección y no `localhost`, porque el servidor escucha solo en `127.0.0.1`). La primera compilación tarda cerca de un minuto; luego recarga con cada cambio.

Pantallas de acceso:

| Dirección | Quién entra |
|---|---|
| `/admin/login` | administrador de la plataforma (el creado en el paso 8 de la guía del back-end) |
| `/<identificador-de-la-clínica>/login` | personal y propietarios de cada clínica |

Verificación rápida (con la API iniciada):

1. `http://127.0.0.1:4200/` responde con la pantalla «¡Hola de nuevo!».
2. `http://127.0.0.1:4200/api/v1/actuator/health/liveness` responde `{"status":"UP"}` (pasa por el proxy hasta la API).
3. Iniciar sesión en `/admin/login` con el administrador lleva a `/dashboard`.

## 5. Compilar

```bash
npm run build
```

Genera la aplicación optimizada en `dist/vetsystem-frontend/browser/` (carpeta lista para servir como sitio estático). Para otra configuración: `npm run build -- --configuration development`.

## 6. Pruebas

```bash
npm run test:ci
```

Ejecuta toda la suite una vez en Chrome sin cabeza (1284 pruebas) y termina con `TOTAL: 1284 SUCCESS` (el número crece con el código). Genera el informe de cobertura en `coverage/vetsystem-frontend/`.

Si Chrome no está en una ubicación estándar, indique su ruta:

bash:

```bash
CHROME_BIN="/ruta/a/chrome" npm run test:ci
```

PowerShell:

```powershell
$env:CHROME_BIN = 'C:\Program Files\Google\Chrome\Application\chrome.exe'; npm run test:ci
```

`npm test` abre Chrome con ventana y se queda observando cambios (útil mientras se escriben pruebas).

## 7. Despliegue

El front se publica como sitio estático en **Vercel**, con dominio propio (archivo `CNAME`).

| Ajuste en Vercel | Valor |
|---|---|
| Repositorio y rama de producción | este repositorio, rama `main` |
| Comando de instalación | `npm ci` |
| Comando de compilación | `npm run build` |
| Directorio de salida | `dist/vetsystem-frontend/browser` |
| Variables de entorno | ninguna |

`vercel.json` ya incluye lo necesario y no requiere ajustes manuales:

- Reenvía `/api/v1/*` a la API (`rewrites`), de modo que el navegador solo habla con el dominio del front y las cookies de sesión quedan en el mismo sitio.
- Cualquier ruta sin extensión devuelve `index.html` (navegación de la SPA).
- Cabeceras de seguridad: `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` y `Permissions-Policy`.
- Caché: los archivos con huella (`chunk-*`, `main-*`, tipografías) se guardan un año; `index.html` nunca.

Flujo de cambios: todo entra por `pull request` hacia `main`; Vercel despliega al fusionar. Antes de fusionar, compruebe que `npm run build` y `npm run test:ci` pasan.

Cualquier otro servidor estático sirve la carpeta compilada si reenvía `/api/v1` a la API y devuelve `index.html` en las rutas desconocidas.

## 8. Solución de problemas

| Síntoma | Causa y solución |
|---|---|
| `npm ci` falla con `EBADENGINE` | La versión de Node no cumple lo que exige Angular CLI 21: instale Node 20.19+, 22.12+ o 24. |
| `npm run start:e2e` no compila con `Property 'googleRedirectUri' does not exist` | Código anterior a la corrección de `environment.e2e.ts`: actualice la rama. |
| La pantalla de acceso carga pero iniciar sesión responde 403 `Origen de solicitud no permitido` | Abrió el front desde un origen que la API no permite. Use `http://127.0.0.1:4200` o `http://localhost:4200`, o agregue el origen a `CORS_ALLOWED_ORIGINS` en el back-end. |
| Iniciar sesión falla con error de red o de servidor (5xx) | La API no está iniciada o no es alcanzable en `127.0.0.1:8080`. Compruebe `http://127.0.0.1:8080/api/v1/actuator/health/liveness`. |
| `npm run test:ci` no encuentra Chrome | Instale Chrome o defina `CHROME_BIN` (paso 6). |
| El puerto 4200 está ocupado | Cierre el otro servidor o ejecute `npx ng serve --configuration=e2e --proxy-config proxy.e2e.conf.json --host 127.0.0.1 --port 4300` (y agregue `http://127.0.0.1:4300` a `CORS_ALLOWED_ORIGINS`). |
| En producción el navegador bloquea llamadas con un error de `Content-Security-Policy` | La dirección de la API cambió y no se actualizó `vercel.json` (sección 3.1). |

## Licencia

Ver [`LICENSE`](LICENSE).
