import cloudscraper
from bs4 import BeautifulSoup
import json
import re
import time

scraper = cloudscraper.create_scraper(browser={'browser': 'chrome', 'platform': 'windows', 'desktop': True})

OBJETIVOS = [
    # Americas (6 equipos)
    "OXY", "canezerra", "brawk", "keiko", "johnqt", "Zellsis",
    "zekken", "mada", "skuba", "eeiu", "Ethan",
    "Neon", "spike", "blowz", "erde", "lukxo",
    "vora", "Cryocells", "Asuna", "Timotino", "bang",
    "HYUNMIN", "Sato", "trent", "kiNgg", "leaf",
    "DaviH", "tkzin", "artzin", "basic", "cortezia",
    # EMEA (6 equipos)
    "kaajak", "marteen", "Cloud", "valyn", "Minny",
    "kozzy", "Alfajer", "Boaster", "Ruxic", "MAGNUM",
    "LewN", "N4RRATE", "avez", "dos9", "SUYGETSU", "sheydos",
    "jawgemo", "Jamppi", "Sayonara", "PROFEK", "Chronicle",
    "aspas", "Wo0t", "batujnax", "hezacoil", "yetujey",
    "benjyfishy", "hiro", "Jamelinho213", "RieNs", "chloric",
    # Pacific (3 equipos)
    "TenZ", "crashies", "stax", "BuZz", "iZu",
    "something", "f0rsakeN", "invy", "PatMen", "primmie",
    "t3xture", "Karon", "Dambi", "MaKo", "Ray", "Xiesta",
    # China (6 equipos)
    "ZmjjKK", "Zeus", "d4v41", "happywei", "WsLeo",
    "Jieni7", "stew", "Rossy", "iamgrq", "zjc",
    "whzy", "nephh", "Knight", "alvinboy", "Smoggy",
    "Yoyo", "Satoshi", "heybay", "babybay", "Erv", "Razziss",
    "splash", "slowly", "xihe", "SiuFatBB",
    "Kai", "nobody", "CHICHOO", "Nicc", "Abo"
]

ROOKIES_T2 = {
    "canezerra", "Sayonara", "Minny", "blowz", "lukxo", "kozzy",
    "dos9", "erde", "Neon", "spike", "Zeus", "Timotino",
    "batujnax", "hezacoil", "Sato", "DaviH", "tkzin", "basic",
    "Jamelinho213", "PatMen", "primmie", "Ray", "Xiesta",
    "Jieni7", "zjc", "alvinboy", "Yoyo", "Erv", "Razziss",
    "splash", "xihe", "Nicc"
}

OVERRIDES = {
    "OXY": {"AIM": 97, "FD": 94, "CLU": 87, "ENT": 92, "UTI": 72, "IGL": 62, "CONF": 88, "CONS": 85, "POT": 94},
    "Boaster": {"AIM": 75, "IGL": 96, "CONF": 92},
    "johnqt": {"IGL": 94, "CONF": 92},
    "valyn": {"IGL": 92},
    "Ethan": {"IGL": 91, "CONF": 94},
    "stax": {"IGL": 90},
    "Jamppi": {"IGL": 84},
    "WsLeo": {"IGL": 85},
    "mada": {"FD": 86, "ENT": 84},
    "Alfajer": {"AIM": 95, "FD": 83, "ENT": 76, "CLU": 92},
    "canezerra": {"CONF": 58, "POT": 95},
    "Sayonara": {"CONF": 54, "POT": 96},
    "TenZ": {"AIM": 90, "FD": 88, "CLU": 85, "ENT": 88, "UTI": 80, "IGL": 64, "CONF": 86, "CONS": 76, "POT": 90},
    "jawgemo": {"AIM": 88, "FD": 91, "ENT": 94, "CLU": 87},
    "marteen": {"AIM": 90, "FD": 88},
    "kaajak": {"AIM": 91, "POT": 94},
    "SUYGETSU": {"AIM": 90, "CLU": 92},
    "sheydos": {"AIM": 88},
    "avez": {"AIM": 84, "IGL": 86},
    "spike": {"AIM": 87, "FD": 88, "ENT": 89},
    "vora": {"IGL": 86},
    "Cryocells": {"AIM": 93, "FD": 90, "CLU": 88, "ENT": 87, "UTI": 74},
    "Asuna": {"FD": 91, "ENT": 92, "UTI": 86, "CONF": 87},
    "bang": {"CLU": 90, "UTI": 91, "CONS": 88},
    "Timotino": {"CONF": 66, "POT": 91},
    # FUT & G2
    "aspas": {"AIM": 96, "FD": 95, "CLU": 91, "ENT": 94, "UTI": 75, "IGL": 64, "CONF": 94, "CONS": 95, "POT": 96},
    "Wo0t": {"AIM": 93, "FD": 89, "CLU": 88, "ENT": 90, "UTI": 85, "CONF": 88, "CONS": 86, "POT": 95},
    "batujnax": {"IGL": 85, "UTI": 88},
    "hezacoil": {"UTI": 89, "CONS": 84},
    "yetujey": {"AIM": 90, "CLU": 91, "CONS": 88},
    "HYUNMIN": {"AIM": 93, "FD": 91, "ENT": 93, "POT": 94},
    "Sato": {"AIM": 90, "FD": 88, "ENT": 90, "POT": 92},
    "trent": {"AIM": 90, "CLU": 91, "UTI": 93, "CONS": 89},
    "kiNgg": {"AIM": 89, "IGL": 93, "UTI": 90, "CONF": 91, "CONS": 91},
    "leaf": {"AIM": 93, "FD": 88, "CLU": 90, "ENT": 86, "CONS": 89},
    # LOUD & Heretics
    "cortezia": {"AIM": 89, "CLU": 90, "CONS": 87},
    "artzin": {"IGL": 84, "UTI": 87},
    "benjyfishy": {"AIM": 91, "CLU": 91, "CONS": 88},
    "RieNs": {"AIM": 92, "CLU": 90, "UTI": 92, "CONS": 90},
    "chloric": {"IGL": 87, "UTI": 88},
    # Paper Rex & Gen.G
    "something": {"AIM": 95, "FD": 94, "ENT": 94, "CONF": 89},
    "f0rsakeN": {"AIM": 92, "FD": 89, "IGL": 86, "UTI": 88, "CONS": 89},
    "primmie": {"AIM": 94, "FD": 91, "ENT": 92, "POT": 95},
    "invy": {"AIM": 89, "CLU": 90, "UTI": 91, "CONS": 88},
    "t3xture": {"AIM": 94, "FD": 93, "ENT": 93, "CONF": 90},
    "Karon": {"AIM": 92, "CLU": 93, "UTI": 92, "CONS": 92},
    "MaKo": {"AIM": 89, "CLU": 92, "UTI": 94, "IGL": 86, "CONS": 91},
    # China (EDG, BLG, Weibo, TYLOO, Trace)
    "stew": {"AIM": 91, "FD": 90, "ENT": 91},
    "Rossy": {"IGL": 86, "UTI": 88},
    "whzy": {"AIM": 92, "FD": 91, "ENT": 92},
    "nephh": {"IGL": 86, "UTI": 88},
    "Smoggy": {"AIM": 91, "CLU": 90, "CONS": 89},
    "babybay": {"AIM": 86, "FD": 89, "ENT": 91, "CONF": 88},
    "SiuFatBB": {"IGL": 87, "UTI": 88},
    "nobody": {"AIM": 89, "FD": 88, "UTI": 89},
    "CHICHOO": {"AIM": 91, "CLU": 93, "UTI": 90, "CONS": 91}
}


def clamp(val, min_v=70, max_v=96):
    return int(max(min_v, min(max_v, round(val))))


def limpiar_float(texto, default=0.0):
    try:
        limpio = texto.replace("%", "").strip()
        return float(limpio) if limpio else default
    except ValueError:
        return default


def normalizar_url_jugador(url_encontrada):
    match = re.search(r"/player/(\d+)", url_encontrada)
    if match:
        player_id = match.group(1)
        return f"https://www.vlr.gg/player/{player_id}"
    return url_encontrada.split("?")[0]


def buscar_url_jugador(nombre):
    url_search = f"https://www.vlr.gg/search/?q={nombre}&type=players"
    resp = scraper.get(url_search, timeout=15)

    if "/player/" in resp.url:
        return normalizar_url_jugador(resp.url)

    soup = BeautifulSoup(resp.text, "html.parser")
    items = soup.select("a.search-item")

    for item in items:
        href = item.get("href", "")
        if "/player/" not in href:
            continue
        titulo = item.select_one("div.search-item-title")
        if titulo and titulo.get_text(strip=True).lower() == nombre.lower():
            return normalizar_url_jugador("https://www.vlr.gg" + href)

    for item in items:
        href = item.get("href", "")
        if "/player/" in href:
            return normalizar_url_jugador("https://www.vlr.gg" + href)

    return None


def extraer_stats_perfil(url_base_jugador, nombre, es_t2=False):
    for span in ["all"]:
        url = f"{url_base_jugador}/?timespan={span}"
        resp = scraper.get(url, timeout=15)
        soup = BeautifulSoup(resp.text, "html.parser")

        tabla = soup.find("table")
        if not tabla:
            continue
        filas = tabla.find_all("tr")

        total_rondas = 0
        sum_rating = sum_acs = sum_kd = sum_kast = sum_adr = sum_kpr = sum_apr = 0.0
        total_fk = total_fd = 0.0

        for fila in filas:
            celdas = fila.find_all("td")
            if len(celdas) < 16:
                continue

            rondas = limpiar_float(celdas[2].text, 0)
            if rondas <= 0:
                continue

            rating = limpiar_float(celdas[3].text, 1.0)
            acs = limpiar_float(celdas[4].text, 200.0)
            kd = limpiar_float(celdas[5].text, 1.0)
            kast = limpiar_float(celdas[6].text, 72.0)
            adr = limpiar_float(celdas[7].text, 130.0)
            kpr = limpiar_float(celdas[8].text, 0.70)
            apr = limpiar_float(celdas[9].text, 0.25)
            fk = limpiar_float(celdas[14].text, 0.0)
            fd = limpiar_float(celdas[15].text, 0.0)

            total_rondas += rondas
            sum_rating += rating * rondas
            sum_acs += acs * rondas
            sum_kd += kd * rondas
            sum_kast += kast * rondas
            sum_adr += adr * rondas
            sum_kpr += kpr * rondas
            sum_apr += apr * rondas
            total_fk += fk
            total_fd += fd

        if total_rondas >= 120 or (span == "all" and total_rondas > 0):
            r_prom = sum_rating / total_rondas
            acs_prom = sum_acs / total_rondas
            kd_prom = sum_kd / total_rondas
            kast_prom = sum_kast / total_rondas
            adr_prom = sum_adr / total_rondas
            apr_prom = sum_apr / total_rondas
            fkpr = total_fk / total_rondas
            fdpr = total_fd / total_rondas

            pen = 4 if es_t2 else 0

            aim_calc = 84 + ((r_prom - 1.05) * 65) + ((adr_prom - 130) * 0.22) - pen
            fd_calc = 78 + ((fkpr - 0.10) * 220) - ((fdpr - 0.10) * 80) - pen
            clu_calc = 78 + ((r_prom - 1.04) * 45) + ((kast_prom - 72) * 1.8) - (pen * 0.5)
            ent_calc = 76 + ((acs_prom - 200) * 0.25) + ((fkpr - 0.10) * 140) - pen
            uti_calc = 76 + ((apr_prom - 0.22) * 95) + ((kast_prom - 71) * 1.2)
            igl_calc = 60 + ((apr_prom - 0.20) * 55) + ((kast_prom - 70) * 0.8)

            return {
                "AIM": clamp(aim_calc, 73, 91 if es_t2 else 95),
                "FD": clamp(fd_calc, 68, 96),
                "CLU": clamp(clu_calc, 70, 95),
                "ENT": clamp(ent_calc, 65, 96),
                "UTI": clamp(uti_calc, 68, 96),
                "IGL": clamp(igl_calc, 55, 80),
                "CONF": clamp(78 + (r_prom - 1.04) * 55 - (pen * 2.5), 52, 95),
                "CONS": clamp(78 + (kast_prom - 72) * 2.8 - pen, 55, 94),
                "POT": clamp(85 + (r_prom - 1.05) * 50, 76, 96),
                "_meta": {
                    "url": url_base_jugador,
                    "timespan": span,
                    "rondas": int(total_rondas),
                    "rating_vlr": round(r_prom, 2),
                    "acs_vlr": round(acs_prom, 1),
                    "kast_vlr": round(kast_prom, 1),
                    "adr_vlr": round(adr_prom, 1)
                }
            }
    return None


def main():
    datos_finales = {}

    for i, jugador in enumerate(OBJETIVOS, 1):
        print(f"[{i}/{len(OBJETIVOS)}] Buscando a {jugador}...", end=" ")
        url_perfil = buscar_url_jugador(jugador)

        if not url_perfil:
            print("No se encontró perfil.")
            continue

        es_t2 = jugador in ROOKIES_T2
        stats = extraer_stats_perfil(url_perfil, jugador, es_t2=es_t2)

        if stats:
            datos_finales[jugador] = stats
            aim_final = OVERRIDES.get(jugador, {}).get("AIM", stats["AIM"])
            print(
                f"OK! ({stats['_meta']['rondas']} rnds [{stats['_meta']['timespan']}] | Rating {stats['_meta']['rating_vlr']} | AIM {aim_final})")
        else:
            print(f"Sin datos en tabla ({url_perfil})")

        time.sleep(0.6)

    for jugador, ajustes in OVERRIDES.items():
        if jugador not in datos_finales:
            datos_finales[jugador] = {"_meta": {"fuente": "Manual / Histórico"}}
        datos_finales[jugador].update(ajustes)

    with open("vlr_sim_stats.json", "w", encoding="utf-8") as f:
        json.dump(datos_finales, f, indent=2, ensure_ascii=False)

    encontrados = len(datos_finales)
    faltantes = set(OBJETIVOS) - set(datos_finales.keys())
    print(f"\nListo! Se guardaron {encontrados}/{len(OBJETIVOS)} jugadores en 'vlr_sim_stats.json'.")
    if faltantes:
        print(f"Faltantes ({len(faltantes)}): {faltantes}")


if __name__ == "__main__":
    main()