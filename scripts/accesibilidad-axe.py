"""Revisión de accesibilidad con axe-core sobre el servidor local con datos de prueba.

Requisitos: servidor de desarrollo en http://localhost:4200 con proxy a la API local
(perfil e2e, que carga los usuarios de prueba), Chrome, selenium y axe-core
(`npm install axe-core` en una carpeta aparte; se indica con AXE_JS).

Uso: AXE_JS=<ruta>/axe.min.js python scripts/accesibilidad-axe.py <carpeta_de_salida>
"""
import json
import os
import re
import sys
import time
import urllib.request

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys

BASE = os.environ.get("BASE_URL", "http://localhost:4200")
API = os.environ.get("API_URL", "http://127.0.0.1:8080/api/v1")
AXE_JS = os.environ["AXE_JS"]
SALIDA = sys.argv[1]
ETIQUETAS_EN_INGLES = re.compile(r"\b(First Page|Last Page|Next Page|Previous Page|Rows per page|Page \d+|Jump to page|Go to page)\b", re.I)
TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]
MAX_RUTAS_POR_ROL = 200
TABS_POR_PANTALLA = 25

fixtures = json.load(urllib.request.urlopen(f"{API}/setup/e2e/fixtures"))
slug = "e2e-20999999991"
ROLES = [
    {"rol": "administrador de la clínica", "login": f"{BASE}/{slug}/login", "usuario": fixtures["adminEmail"], "clave": fixtures["adminPassword"]},
    {"rol": "veterinario", "login": f"{BASE}/{slug}/login", "usuario": fixtures["vetEmail"], "clave": fixtures["vetPassword"]},
    {"rol": "propietario", "login": f"{BASE}/{slug}/login", "usuario": fixtures["ownerEmail"], "clave": fixtures["ownerPassword"]},
]

axe_fuente = open(AXE_JS, encoding="utf-8").read()


def navegador(ancho=1366, alto=768):
    o = Options()
    o.add_argument("--headless=new")
    o.add_argument(f"--window-size={ancho},{alto}")
    o.add_argument("--lang=es-PE")
    return webdriver.Chrome(options=o)


def iniciar_sesion(d, rol):
    d.get(rol["login"])
    time.sleep(3)
    d.find_element(By.ID, "username").send_keys(rol["usuario"])
    d.find_element(By.ID, "password").send_keys(rol["clave"])
    d.find_element(By.CSS_SELECTOR, "button[type=submit]").click()
    for _ in range(30):
        time.sleep(1)
        ruta = d.execute_script("return location.pathname")
        if "/login" not in ruta:
            return ruta
    return None


def rutas_del_menu(d):
    hrefs = d.execute_script(
        "return [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href'))")
    vistas = []
    for h in hrefs:
        if not h or not h.startswith("/") or h.startswith("//") or "logout" in h:
            continue
        h = h.split("?")[0].split("#")[0]
        if h not in vistas:
            vistas.append(h)
    return vistas[:MAX_RUTAS_POR_ROL]


def rutas_estaticas():
    ruta = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "app", "authenticated.routes.ts")
    texto = open(ruta, encoding="utf-8").read()
    rutas = []
    for p in re.findall(r"path: '([^']+)'", texto):
        if ":" in p or "*" in p or p == "":
            continue
        rutas.append("/" + p)
    return rutas


def resumir_axe(resultado):
    out = []
    for v in resultado["violations"]:
        out.append({
            "regla": v["id"], "impacto": v["impact"], "descripcion": v["help"],
            "elementos": len(v["nodes"]),
            "ejemplos": [n["target"][-1] if n["target"] else "" for n in v["nodes"][:3]],
        })
    return out


def pasar_por_tab(d):
    d.execute_script("document.activeElement && document.activeElement.blur()")
    d.find_element(By.TAG_NAME, "body").click()
    sin_indicador = []
    cuerpo = d.find_element(By.TAG_NAME, "body")
    for _ in range(TABS_POR_PANTALLA):
        cuerpo.send_keys(Keys.TAB)
        info = d.execute_script("""
          const e = document.activeElement;
          if (!e || e === document.body) return null;
          const s = getComputedStyle(e);
          const r = e.getBoundingClientRect();
          const visible = r.width > 0 && r.height > 0;
          const contorno = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0;
          const sombra = s.boxShadow && s.boxShadow !== 'none';
          let hijo = false;
          for (const c of e.querySelectorAll('*')) {
            const t = getComputedStyle(c);
            if ((t.outlineStyle !== 'none' && parseFloat(t.outlineWidth) > 0) || (t.boxShadow && t.boxShadow !== 'none')) { hijo = true; break; }
          }
          const nombre = e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/).slice(0, 3).join('.') : '');
          return { visible, ok: contorno || sombra || hijo, nombre };
        """)
        if info and info["visible"] and not info["ok"]:
            sin_indicador.append(info["nombre"])
    return sorted(set(sin_indicador))


def revisar(d, ruta):
    d.get(BASE + ruta)
    time.sleep(3)
    actual = d.execute_script("return location.pathname")
    d.execute_script(axe_fuente)
    r = d.execute_async_script(
        "const cb = arguments[arguments.length-1];"
        f"axe.run(document, {{runOnly: {{type:'tag', values: {json.dumps(TAGS)}}}}}).then(cb);")
    etiquetas = d.execute_script("return [...document.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label'))")
    en_ingles = sorted({e for e in etiquetas if ETIQUETAS_EN_INGLES.search(e)})
    paginadores = d.execute_script("return document.querySelectorAll('p-paginator, .p-paginator').length")
    panel = bool(d.execute_script(
        "return !!document.querySelector('.a11y-loader, app-accessibility-widget')"))
    return {
        "ruta": ruta, "rutaFinal": actual, "violaciones": resumir_axe(r),
        "pasadas": len(r["passes"]), "incompletas": len(r["incomplete"]),
        "etiquetasEnIngles": en_ingles, "paginadores": paginadores, "panelDeAccesibilidad": panel,
        "elementosEnfocablesSinIndicador": pasar_por_tab(d),
    }


resultado = {"herramienta": "axe-core " + re.search(r'v?(\d+\.\d+\.\d+)', axe_fuente[:400]).group(1),
             "etiquetas": TAGS, "viewport": "1366x768", "roles": []}
for rol in ROLES:
    d = navegador()
    try:
        entrada = iniciar_sesion(d, rol)
        if entrada is None:
            resultado["roles"].append({"rol": rol["rol"], "error": "no se pudo iniciar sesión"})
            continue
        rutas = [entrada]
        for r in rutas_del_menu(d) + rutas_estaticas():
            if r not in rutas:
                rutas.append(r)
        paginas = []
        for ruta in rutas:
            try:
                paginas.append(revisar(d, ruta))
            except Exception as e:
                paginas.append({"ruta": ruta, "error": str(e)[:200]})
        resultado["roles"].append({"rol": rol["rol"], "paginas": paginas})
    finally:
        d.quit()

os.makedirs(SALIDA, exist_ok=True)
with open(os.path.join(SALIDA, "resultado.json"), "w", encoding="utf-8") as f:
    json.dump(resultado, f, ensure_ascii=False, indent=2)
print("listo", SALIDA)
