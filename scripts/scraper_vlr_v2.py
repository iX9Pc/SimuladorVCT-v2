#!/usr/bin/env python3
"""
VCT SIM 2027 · Scraper & Calibrador Estadístico VLR.gg v2
=========================================================
Pipeline en 2 etapas desacopladas:
  1) --mode fetch   : Descarga cruda desde VLR.gg con checkpoint incremental en
                      scripts/vlr_raw_cache.json (cubre 31 clubes + Agentes Libres,
                      ventanas 90d/180d/365d/all, CL% real y Top 6 Agentes).
  2) --mode compute : Cálculo 100% offline (< 1s) desde la caché:
                      - Ventana adaptativa offseason-safe + Empirical Bayes continuo
                      - Factor de normalización interregional (anclado a LAN)
                      - Mapeo por percentiles dentro de cada rol (alineado al OVR del motor)
                      - Exportación de vlr_sim_stats.json + reporte OVR + backtest.
  3) --mode all     : Ejecuta fetch y luego compute (valor por defecto).

Ejemplos de uso:
  python scripts/scraper_vlr_v2.py --mode fetch
  python scripts/scraper_vlr_v2.py --mode compute
  python scripts/scraper_vlr_v2.py --mode fetch --retry-missing
  python scripts/scraper_vlr_v2.py --mode fetch --only "nAts,Meiy,dgzin,yosemite"

Dependencias:
  pip install cloudscraper beautifulsoup4
"""

import argparse
import json
import math
import os
import re
import sys
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

try:
    import cloudscraper
except ImportError:
    cloudscraper = None

try:
    import requests
except ImportError:
    requests = None

try:
    from bs4 import BeautifulSoup
except ImportError:
    BeautifulSoup = None


# =============================================================================
# 1. CONFIGURACIÓN DE CALIBRACIÓN (EDITABLE EN --mode compute SIN RE-SCRAPEAR)
# =============================================================================

DATA_VERSION = "2027.2.0"

# Factor de fuerza regional calibrado con resultados internacionales (Masters/Champions)
REGION_STRENGTH_FACTOR: Dict[str, float] = {
    "AMERICAS": 1.015,
    "EMEA": 1.005,
    "PACIFIC": 1.000,
    "CHINA": 0.965,
    "FREE_AGENT": 1.000,
}

# Ajuste suave por tier de competición para evitar que stars de T2 inflen rating T1
TIER_RAW_FACTOR: Dict[str, float] = {
    "t1_elite": 1.012,
    "t1": 1.000,
    "t2_rising": 0.945,
}
TIER_COMP_OFFSET: Dict[str, float] = {
    "t1_elite": 1.6,
    "t1": 0.0,
    "t2_rising": -1.8,
}

# Constantes de contracción bayesiana continua (rondas)
EB_RECENT_K = 260.0   # peso forma reciente: r / (r + 260)
EB_PRIOR_K = 180.0    # encogimiento hacia prior de rol en muestras pequeñas
MIN_WINDOW_ROUNDS = 140

# Mapeo de nombres de agente en VLR.gg -> catálogo exacto de VCT SIM 2027
AGENT_NORMALIZE_MAP: Dict[str, str] = {
    "jett": "Jett",
    "raze": "Raze",
    "neon": "Neon",
    "waylay": "Waylay",
    "yoru": "Yoru",
    "phoenix": "Phoenix",
    "iso": "Iso",
    "reyna": "Reyna",
    "sova": "Sova",
    "fade": "Fade",
    "skye": "Skye",
    "gekko": "Gekko",
    "tejo": "Tejo",
    "kayo": "KAY/O",
    "kay/o": "KAY/O",
    "kay-o": "KAY/O",
    "breach": "Breach",
    "omen": "Omen",
    "brimstone": "Brimstone",
    "astra": "Astra",
    "clove": "Clove",
    "viper": "Viper",
    "harbor": "Harbor",
    "cypher": "Cypher",
    "killjoy": "Killjoy",
    "vyse": "Vyse",
    "veto": "Veto",
    "chamber": "Chamber",
    "deadlock": "Deadlock",
    "sage": "Sage",
}


# =============================================================================
# 2. CATÁLOGO COMPLETO DE OBJETIVOS: 31 CLUBES VCT 2027 + AGENTES LIBRES
# =============================================================================
# Formato de cada entrada:
#   id, n (nick), team, reg, r (rol español), is_igl, tier, sub, hints (palabras clave equipo/región)

def _p(
    pid: str,
    n: str,
    team: str,
    reg: str,
    r: str,
    is_igl: bool = False,
    tier: str = "t1",
    sub: int = 0,
    hints: Optional[List[str]] = None,
    vlr_id: Optional[str] = None,
) -> Dict[str, Any]:
    return {
        "id": pid,
        "n": n,
        "team": team,
        "reg": reg,
        "r": r,
        "is_igl": is_igl,
        "tier": tier,
        "sub": sub,
        "hints": hints or [team.lower()],
        "vlr_id": vlr_id,
    }


TARGETS: List[Dict[str, Any]] = [
    # ------------------------ AMERICAS (8 clubes) ------------------------
    # Sentinels
    _p("oxy", "OXY", "Sentinels", "AMERICAS", "Duelista", False, "t1_elite", 0, ["sentinels", "cloud9", "c9"]),
    _p("canezerra", "canezerra", "Sentinels", "AMERICAS", "Flex", False, "t2_rising", 0, ["sentinels", "envy"]),
    _p("brawk", "brawk", "Sentinels", "AMERICAS", "Iniciador", False, "t1", 0, ["sentinels", "nrg", "shopify"]),
    _p("keiko", "keiko", "Sentinels", "AMERICAS", "Controlador/Flex", False, "t1_elite", 0, ["sentinels", "liquid"]),
    _p("johnqt", "johnqt", "Sentinels", "AMERICAS", "IGL/Centinela", True, "t1_elite", 0, ["sentinels", "m80"]),
    _p("zellsis", "Zellsis", "Sentinels", "AMERICAS", "Suplente/Flex", False, "t1", 1, ["sentinels", "cloud9"]),
    # 100 Thieves
    _p("cryocells", "Cryocells", "100 Thieves", "AMERICAS", "Duelista/Centinela", False, "t1_elite", 0, ["100 thieves", "100t"]),
    _p("asuna", "Asuna", "100 Thieves", "AMERICAS", "Duelista/Flex", False, "t1", 0, ["100 thieves", "100t"]),
    _p("timotino", "Timotino", "100 Thieves", "AMERICAS", "Flex/Duelista", False, "t2_rising", 0, ["100 thieves", "100t", "tsm"]),
    _p("bang", "bang", "100 Thieves", "AMERICAS", "Controlador", False, "t1_elite", 0, ["100 thieves", "sentinels"]),
    _p("vora", "vora", "100 Thieves", "AMERICAS", "Iniciador/IGL", True, "t1", 0, ["100 thieves", "100t", "tsm"]),
    # G2 Esports
    _p("hyunmin", "HYUNMIN", "G2 Esports", "AMERICAS", "Duelista", False, "t1_elite", 0, ["g2", "drx"]),
    _p("sato", "Sato", "G2 Esports", "AMERICAS", "Flex", False, "t2_rising", 0, ["g2", "leviatan", "lev", "m80"]),
    _p("trent", "trent", "G2 Esports", "AMERICAS", "Iniciador", False, "t1_elite", 0, ["g2", "guard"]),
    _p("kingg", "kiNgg", "G2 Esports", "AMERICAS", "Controlador/IGL", True, "t1_elite", 0, ["g2", "leviatan"]),
    _p("leaf", "leaf", "G2 Esports", "AMERICAS", "Centinela", False, "t1_elite", 0, ["g2", "cloud9"]),
    # NRG
    _p("zekken", "zekken", "NRG", "AMERICAS", "Duelista", False, "t1_elite", 0, ["nrg", "sentinels"]),
    _p("mada", "mada", "NRG", "AMERICAS", "Controlador/Flex", False, "t1", 0, ["nrg", "shopify"]),
    _p("skuba", "skuba", "NRG", "AMERICAS", "Controlador/Centinela", False, "t1", 0, ["nrg", "oxygen", "oxg"]),
    _p("eeiu", "eeiu", "NRG", "AMERICAS", "Iniciador", False, "t1_elite", 0, ["nrg", "100 thieves"]),
    _p("ethan", "Ethan", "NRG", "AMERICAS", "IGL/Flex", True, "t1_elite", 0, ["nrg", "evil geniuses"]),
    # LOUD
    _p("tkzin", "tkzin", "LOUD", "AMERICAS", "Duelista", False, "t2_rising", 0, ["loud", "2game", "mibr"]),
    _p("davih", "DaviH", "LOUD", "AMERICAS", "Iniciador/Flex", False, "t2_rising", 0, ["loud", "furia", "sagaz"]),
    _p("artzin", "artzin", "LOUD", "AMERICAS", "Flex/IGL", True, "t1", 0, ["loud", "mibr"]),
    _p("basic", "basic", "LOUD", "AMERICAS", "Controlador", False, "t2_rising", 0, ["loud", "brasil", "br"]),
    _p("cortezia", "cortezia", "LOUD", "AMERICAS", "Centinela", False, "t1", 0, ["loud", "mibr", "red canids"]),
    # Leviatán
    _p("neon-lev", "Neon", "Leviatán", "AMERICAS", "Duelista", False, "t2_rising", 0, ["leviatan", "lev", "latam", "argentina"]),
    _p("spike", "spike", "Leviatán", "AMERICAS", "Duelista/Flex", False, "t2_rising", 0, ["leviatan", "2game", "spikezin"]),
    _p("blowz", "blowz", "Leviatán", "AMERICAS", "Iniciador", False, "t2_rising", 0, ["leviatan", "lev"]),
    _p("erde", "erde", "Leviatán", "AMERICAS", "Controlador/IGL", True, "t2_rising", 0, ["leviatan", "lev", "all knights"]),
    _p("lukxo", "lukxo", "Leviatán", "AMERICAS", "Centinela", False, "t2_rising", 0, ["leviatan", "loud"]),
    # MIBR (NUEVO)
    _p("dgzin", "dgzin", "MIBR", "AMERICAS", "Duelista", False, "t1", 0, ["mibr", "loud", "furia"]),
    _p("turkish", "turkish", "MIBR", "AMERICAS", "Centinela", False, "t2_rising", 0, ["mibr", "brazil", "br"]),
    _p("kring", "Kring", "MIBR", "AMERICAS", "Iniciador/Flex", False, "t2_rising", 0, ["mibr", "brazil", "br"]),
    _p("phc", "phc", "MIBR", "AMERICAS", "Controlador", False, "t2_rising", 0, ["mibr", "brazil", "br"]),
    _p("mazino", "Mazino", "MIBR", "AMERICAS", "Flex/IGL", True, "t1_elite", 0, ["mibr", "kru", "leviatan"]),
    # KRÜ Esports (NUEVO)
    _p("raised", "raised", "KRÜ Esports", "AMERICAS", "Duelista", False, "t2_rising", 0, ["kru", "latam"]),
    _p("darker", "Darker", "KRÜ Esports", "AMERICAS", "Flex/Controlador", False, "t2_rising", 0, ["kru", "latam", "colombia"]),
    _p("david-kru", "David", "KRÜ Esports", "AMERICAS", "Controlador/Flex", False, "t2_rising", 0, ["kru", "latam", "six karma", "all knights"]),
    _p("shyy", "Shyy", "KRÜ Esports", "AMERICAS", "Centinela", False, "t1", 0, ["kru", "leviatan"]),
    _p("beng", "benG", "KRÜ Esports", "AMERICAS", "Iniciador/IGL", True, "t2_rising", 0, ["kru", "latam"]),

    # -------------------------- EMEA (8 clubes) --------------------------
    # Team Vitality
    _p("jawgemo", "jawgemo", "Team Vitality", "EMEA", "Duelista", False, "t1_elite", 0, ["vitality", "g2", "eg"]),
    _p("jamppi", "Jamppi", "Team Vitality", "EMEA", "Iniciador/IGL", True, "t1", 0, ["vitality", "bbl", "liquid"]),
    _p("sayonara", "Sayonara", "Team Vitality", "EMEA", "Flex/Duelista", False, "t2_rising", 0, ["vitality", "fnatic", "moldova"]),
    _p("profek", "PROFEK", "Team Vitality", "EMEA", "Controlador", False, "t1", 0, ["vitality", "bbl"]),
    _p("chronicle", "Chronicle", "Team Vitality", "EMEA", "Flex/Iniciador", False, "t1_elite", 0, ["vitality", "fnatic"]),
    # Fnatic
    _p("kaajak", "kaajak", "Fnatic", "EMEA", "Duelista", False, "t1_elite", 0, ["fnatic", "apeks"]),
    _p("marteen", "marteen", "Fnatic", "EMEA", "Duelista/Flex", False, "t1_elite", 0, ["fnatic", "karmine", "gentle"]),
    _p("cloud", "Cloud", "Fnatic", "EMEA", "Iniciador", False, "t1_elite", 0, ["fnatic", "giantx", "giants"]),
    _p("valyn", "valyn", "Fnatic", "EMEA", "Controlador/IGL", True, "t1_elite", 0, ["fnatic", "g2"]),
    _p("minny", "Minny", "Fnatic", "EMEA", "Centinela", False, "t2_rising", 0, ["fnatic", "gentle mates", "m8"]),
    # Team Heretics
    _p("jamelinho213", "Jamelinho213", "Team Heretics", "EMEA", "Duelista", False, "t2_rising", 0, ["heretics", "france", "joblife"]),
    _p("hiro", "hiro", "Team Heretics", "EMEA", "Flex", False, "t1", 0, ["heretics", "navi", "fnatic"]),
    _p("riens", "RieNs", "Team Heretics", "EMEA", "Iniciador", False, "t1_elite", 0, ["heretics"]),
    _p("chloric", "chloric", "Team Heretics", "EMEA", "Controlador/IGL", True, "t1", 0, ["heretics", "envy", "na"]),
    _p("benjyfishy", "benjyfishy", "Team Heretics", "EMEA", "Centinela", False, "t1_elite", 0, ["heretics"]),
    # Karmine Corp
    _p("lewn", "LewN", "Karmine Corp", "EMEA", "Duelista", False, "t1", 0, ["karmine", "bbl"]),
    _p("n4rrate", "N4RRATE", "Karmine Corp", "EMEA", "Iniciador/Flex", False, "t1_elite", 0, ["karmine", "sentinels"]),
    _p("avez", "avez", "Karmine Corp", "EMEA", "Controlador/IGL", True, "t1", 0, ["karmine", "kc"]),
    _p("dos9", "dos9", "Karmine Corp", "EMEA", "Controlador/Flex", False, "t2_rising", 0, ["karmine", "boom"]),
    _p("suygetsu", "SUYGETSU", "Karmine Corp", "EMEA", "Centinela", False, "t1_elite", 0, ["karmine", "navi"]),
    _p("chaza", "Chaza", "Karmine Corp", "EMEA", "Suplente/Flex", False, "t2_rising", 1, ["karmine", "uk", "emea"]),
    # Gentle Mates
    _p("kozzy", "kozzy", "Gentle Mates", "EMEA", "Duelista/Flex", False, "t2_rising", 0, ["gentle", "m8", "romania"]),
    _p("alfajer", "Alfajer", "Gentle Mates", "EMEA", "Centinela", False, "t1_elite", 0, ["gentle", "fnatic"]),
    _p("boaster", "Boaster", "Gentle Mates", "EMEA", "Controlador/IGL", True, "t1_elite", 0, ["gentle", "fnatic"]),
    _p("ruxic", "Ruxic", "Gentle Mates", "EMEA", "Controlador/Flex", False, "t1", 0, ["gentle", "navi", "fire flux"]),
    _p("magnum", "MAGNUM", "Gentle Mates", "EMEA", "Iniciador/Centinela", False, "t1", 0, ["gentle", "karmine", "apeks"]),
    # FUT Esports
    _p("aspas", "aspas", "FUT Esports", "EMEA", "Duelista", False, "t1_elite", 0, ["fut", "mibr", "leviatan", "loud"]),
    _p("wo0t", "Wo0t", "FUT Esports", "EMEA", "Flex", False, "t1_elite", 0, ["fut", "heretics"]),
    _p("batujnax", "batujnax", "FUT Esports", "EMEA", "Iniciador/IGL", True, "t2_rising", 0, ["fut", "apeks", "turkey"]),
    _p("hezacoil", "hezacoil", "FUT Esports", "EMEA", "Controlador", False, "t2_rising", 0, ["fut", "turkey"]),
    _p("yetujey", "yetujey", "FUT Esports", "EMEA", "Centinela", False, "t1", 0, ["fut"]),
    # Team Liquid (NUEVO)
    _p("kamo", "kamo", "Team Liquid", "EMEA", "Duelista", False, "t1", 0, ["liquid", "koi"]),
    _p("gsr", "GSR", "Team Liquid", "EMEA", "Iniciador/Flex", False, "t2_rising", 0, ["liquid", "serbia", "emea"]),
    _p("kachoww", "Kachoww", "Team Liquid", "EMEA", "Flex/Duelista", False, "t2_rising", 0, ["liquid", "turkey", "emea"]),
    _p("kicks", "Kicks", "Team Liquid", "EMEA", "Controlador", False, "t1", 0, ["liquid", "vitality"]),
    _p("nats", "nAts", "Team Liquid", "EMEA", "Centinela/IGL", True, "t1_elite", 0, ["liquid", "m3c", "gambit"]),
    # BBL Esports (NUEVO)
    _p("comeback", "ComeBack", "BBL Esports", "EMEA", "Duelista", False, "t2_rising", 0, ["bbl", "gentle", "pcific", "turkey"]),
    _p("lar0k", "Lar0k", "BBL Esports", "EMEA", "Flex", False, "t1", 0, ["bbl", "turkey"]),
    _p("loita", "Loita", "BBL Esports", "EMEA", "Controlador", False, "t1", 0, ["bbl", "turkey"]),
    _p("oroni", "oroni", "BBL Esports", "EMEA", "Centinela", False, "t2_rising", 0, ["bbl", "turkey"]),
    _p("rose", "Rosé", "BBL Esports", "EMEA", "Iniciador/IGL", True, "t1", 0, ["bbl", "pcific", "turkey"]),

    # ------------------------ PACIFIC (7 clubes) -------------------------
    # Paper Rex
    _p("something", "something", "Paper Rex", "PACIFIC", "Duelista", False, "t1_elite", 0, ["paper rex", "prx"]),
    _p("primmie", "primmie", "Paper Rex", "PACIFIC", "Duelista/Flex", False, "t1_elite", 0, ["paper rex", "talon"]),
    _p("forsaken", "f0rsakeN", "Paper Rex", "PACIFIC", "Flex/IGL", True, "t1_elite", 0, ["paper rex", "prx"]),
    _p("invy", "invy", "Paper Rex", "PACIFIC", "Iniciador", False, "t1_elite", 0, ["paper rex", "secret"]),
    _p("patmen", "PatMen", "Paper Rex", "PACIFIC", "Controlador/Centinela", False, "t1", 0, ["paper rex", "prx"]),
    # T1
    _p("buzz", "BuZz", "T1", "PACIFIC", "Duelista", False, "t1_elite", 0, ["t1", "drx"]),
    _p("izu", "iZu", "T1", "PACIFIC", "Flex/Duelista", False, "t1", 0, ["t1"]),
    _p("tenz", "TenZ", "T1", "PACIFIC", "Controlador/Flex", False, "t1_elite", 0, ["t1", "sentinels"]),
    _p("crashies", "crashies", "T1", "PACIFIC", "Iniciador", False, "t1", 0, ["t1", "fnatic", "nrg"]),
    _p("stax", "stax", "T1", "PACIFIC", "Controlador/IGL", True, "t1_elite", 0, ["t1", "drx"]),
    # Gen.G
    _p("t3xture", "t3xture", "Gen.G", "PACIFIC", "Duelista", False, "t1_elite", 0, ["gen.g", "geng"]),
    _p("dambi", "Dambi", "Gen.G", "PACIFIC", "Flex/Duelista", False, "t1", 0, ["gen.g", "nongshim", "sin prisa"]),
    _p("ray", "Ray", "Gen.G", "PACIFIC", "Controlador/Flex", False, "t2_rising", 0, ["gen.g", "korea", "kr"]),
    _p("karon", "Karon", "Gen.G", "PACIFIC", "Iniciador/Controlador", False, "t1_elite", 0, ["gen.g", "geng"]),
    _p("mako", "MaKo", "Gen.G", "PACIFIC", "Controlador/IGL", True, "t1_elite", 0, ["gen.g", "drx"]),
    _p("xiesta", "Xiesta", "Gen.G", "PACIFIC", "Suplente/Flex", False, "t2_rising", 1, ["gen.g", "korea", "kr"]),
    # Rex Regum Qeon (NUEVO)
    _p("jemkin", "Jemkin", "Rex Regum Qeon", "PACIFIC", "Duelista", False, "t1_elite", 0, ["rrq", "rex regum"]),
    _p("monyet", "Monyet", "Rex Regum Qeon", "PACIFIC", "Controlador/Flex", False, "t1", 0, ["rrq", "paper rex"]),
    _p("autumn-player", "autumn", "Rex Regum Qeon", "PACIFIC", "Duelista/Flex", False, "t1", 0, ["rrq", "fpx", "t1"]),
    _p("xffero", "xffero", "Rex Regum Qeon", "PACIFIC", "Centinela", False, "t1", 0, ["rrq", "rex regum"]),
    _p("xavi8k", "xavi8k", "Rex Regum Qeon", "PACIFIC", "Iniciador/IGL", True, "t1", 0, ["rrq", "oasis", "philippines"]),
    # ZETA DIVISION (NUEVO)
    _p("absol", "Absol", "ZETA DIVISION", "PACIFIC", "Duelista", False, "t2_rising", 0, ["zeta", "murash", "japan"]),
    _p("syouta", "SyouTa", "ZETA DIVISION", "PACIFIC", "Controlador/Flex", False, "t1", 0, ["zeta", "fennel"]),
    _p("eko", "eKo", "ZETA DIVISION", "PACIFIC", "Iniciador", False, "t1", 0, ["zeta", "gen.g", "korea"]),
    _p("yatsuka", "yatsuka", "ZETA DIVISION", "PACIFIC", "Centinela/Flex", False, "t2_rising", 0, ["zeta", "riddle", "japan"]),
    _p("ken-zeta", "KEN", "ZETA DIVISION", "PACIFIC", "Flex/IGL", True, "t2_rising", 0, ["zeta", "japan", "jp"]),
    # FULL SENSE (NUEVO)
    _p("ara", "ara", "FULL SENSE", "PACIFIC", "Duelista", False, "t2_rising", 0, ["full sense", "thailand"]),
    _p("killua", "Killua", "FULL SENSE", "PACIFIC", "Flex/Iniciador", False, "t1", 0, ["full sense", "talon", "thailand"]),
    _p("jitboys", "JitBoyS", "FULL SENSE", "PACIFIC", "Centinela", False, "t1", 0, ["full sense", "talon"]),
    _p("leviathan-fs", "Leviathan", "FULL SENSE", "PACIFIC", "Controlador", False, "t1", 0, ["full sense", "thailand", "mit"]),
    _p("kr1stal", "Kr1stal", "FULL SENSE", "PACIFIC", "Iniciador/IGL", True, "t1", 0, ["full sense", "global esports", "scarz"]),
    _p("seph1roth", "seph1roth", "FULL SENSE", "PACIFIC", "Suplente/IGL", True, "t2_rising", 1, ["full sense", "thailand"]),
    # Crazy Raccoon (NUEVO)
    _p("meiy", "Meiy", "Crazy Raccoon", "PACIFIC", "Duelista", False, "t1_elite", 0, ["crazy raccoon", "dfm", "detonation"]),
    _p("akame", "Akame", "Crazy Raccoon", "PACIFIC", "Iniciador/Flex", False, "t1", 0, ["crazy raccoon", "dfm", "reject"]),
    _p("aace", "Aace", "Crazy Raccoon", "PACIFIC", "Centinela/Flex", False, "t2_rising", 0, ["crazy raccoon", "riddle", "fennel", "japan"]),
    _p("sugarz3ro", "SugarZ3ro", "Crazy Raccoon", "PACIFIC", "Controlador", False, "t1_elite", 0, ["crazy raccoon", "zeta"]),
    _p("clz", "CLZ", "Crazy Raccoon", "PACIFIC", "Flex/IGL", True, "t1", 0, ["crazy raccoon", "zeta", "fennel"]),

    # ------------------------- CHINA (8 clubes) --------------------------
    # Xi Lai Gaming
    _p("zmjjkk", "ZmjjKK", "Xi Lai Gaming", "CHINA", "Duelista", False, "t1_elite", 0, ["xlg", "edg", "edward"]),
    _p("zeus-xlg", "Zeus", "Xi Lai Gaming", "CHINA", "Duelista/Flex", False, "t2_rising", 0, ["xlg", "xi lai", "china"]),
    _p("d4v41", "d4v41", "Xi Lai Gaming", "CHINA", "Flex/Centinela", False, "t1_elite", 0, ["xlg", "paper rex", "prx"]),
    _p("happywei", "happywei", "Xi Lai Gaming", "CHINA", "Centinela/Controlador", False, "t1", 0, ["xlg", "xi lai"]),
    _p("wsleo", "WsLeo", "Xi Lai Gaming", "CHINA", "Iniciador/IGL", True, "t1", 0, ["xlg", "xi lai"]),
    # EDward Gaming
    _p("stew", "stew", "EDward Gaming", "CHINA", "Duelista", False, "t1", 0, ["edg", "jdg", "jd gaming"]),
    _p("jieni7", "Jieni7", "EDward Gaming", "CHINA", "Duelista/Flex", False, "t2_rising", 0, ["edg", "edward"]),
    _p("rossy", "Rossy", "EDward Gaming", "CHINA", "Iniciador/IGL", True, "t1", 0, ["edg", "cloud9", "t1"]),
    _p("iamgrq", "iamgrq", "EDward Gaming", "CHINA", "Controlador", False, "t1", 0, ["edg", "jdg", "china"]),
    _p("yosemite", "yosemite", "EDward Gaming", "CHINA", "Centinela", False, "t1", 0, ["edg", "blg", "bilibili", "wolves"]),
    _p("zjc", "zjc", "EDward Gaming", "CHINA", "Suplente/Centinela", False, "t2_rising", 1, ["edg", "edward", "china"]),
    # Bilibili Gaming
    _p("whzy", "whzy", "Bilibili Gaming", "CHINA", "Duelista", False, "t1_elite", 0, ["bilibili", "blg"]),
    _p("alvinboy", "alvinboy", "Bilibili Gaming", "CHINA", "Centinela/Flex", False, "t2_rising", 0, ["bilibili", "blg", "nova"]),
    _p("nephh", "nephh", "Bilibili Gaming", "CHINA", "Flex/IGL", True, "t1", 0, ["bilibili", "blg", "bleed"]),
    _p("smoggy", "Smoggy", "Bilibili Gaming", "CHINA", "Controlador/Flex", False, "t1_elite", 0, ["bilibili", "edg"]),
    _p("knight", "Knight", "Bilibili Gaming", "CHINA", "Iniciador", False, "t1", 0, ["bilibili", "blg"]),
    # Weibo Gaming
    _p("babybay", "babybay", "Weibo Gaming", "CHINA", "Duelista", False, "t1", 0, ["weibo", "g2", "faze"]),
    _p("yoyo", "Yoyo", "Weibo Gaming", "CHINA", "Flex/Duelista", False, "t2_rising", 0, ["weibo", "china", "taiwan"]),
    _p("heybay", "heybay", "Weibo Gaming", "CHINA", "Iniciador/IGL", True, "t1", 0, ["weibo", "trace", "fpx"]),
    _p("lysoar", "Lysoar", "Weibo Gaming", "CHINA", "Controlador/Centinela", False, "t1", 0, ["weibo", "wolves", "fpx"]),
    _p("erv", "Erv", "Weibo Gaming", "CHINA", "Centinela", False, "t2_rising", 0, ["weibo", "china"]),
    _p("satoshi", "Satoshi", "Weibo Gaming", "CHINA", "Suplente/Controlador", False, "t2_rising", 1, ["weibo", "china"]),
    _p("razziss", "Razziss", "Weibo Gaming", "CHINA", "Suplente/Flex", False, "t2_rising", 1, ["weibo", "russia"]),
    # TYLOO
    _p("splash", "splash", "TYLOO", "CHINA", "Duelista", False, "t2_rising", 0, ["tyloo", "indonesia"]),
    _p("slowly", "slowly", "TYLOO", "CHINA", "Flex/Duelista", False, "t1", 0, ["tyloo"]),
    _p("siufatbb", "SiuFatBB", "TYLOO", "CHINA", "Iniciador/IGL", True, "t1", 0, ["tyloo", "wolves"]),
    _p("sunflower", "sunfloweR", "TYLOO", "CHINA", "Controlador", False, "t2_rising", 0, ["tyloo", "china"]),
    _p("sharks", "Sharks", "TYLOO", "CHINA", "Centinela", False, "t2_rising", 0, ["tyloo", "china"]),
    _p("xihe", "xihe", "TYLOO", "CHINA", "Suplente/Controlador", False, "t2_rising", 1, ["tyloo", "china"]),
    # Trace Esports
    _p("kai", "Kai", "Trace Esports", "CHINA", "Duelista", False, "t1", 0, ["trace"]),
    _p("nobody", "nobody", "Trace Esports", "CHINA", "Iniciador", False, "t1_elite", 0, ["trace", "edg"]),
    _p("nicc", "Nicc", "Trace Esports", "CHINA", "Controlador/IGL", True, "t2_rising", 0, ["trace", "drg"]),
    _p("chichoo", "CHICHOO", "Trace Esports", "CHINA", "Centinela/Controlador", False, "t1_elite", 0, ["trace", "edg"]),
    _p("fengf", "FengF", "Trace Esports", "CHINA", "Flex", False, "t1", 0, ["trace"]),
    _p("abo", "Abo", "Trace Esports", "CHINA", "Suplente/Flex", False, "t1", 1, ["trace", "fpx"]),
    # JD Gaming (NUEVO)
    _p("glacier", "glacier", "JD Gaming", "CHINA", "Duelista", False, "t2_rising", 0, ["jdg", "china"]),
    _p("zhe", "zhe", "JD Gaming", "CHINA", "Flex/Duelista", False, "t2_rising", 0, ["jdg", "china"]),
    _p("berlin", "BerLIN", "JD Gaming", "CHINA", "Iniciador/IGL", True, "t1", 0, ["jdg", "fpx"]),
    _p("jkuro", "jkuro", "JD Gaming", "CHINA", "Controlador", False, "t1", 0, ["jdg", "jd gaming"]),
    _p("yuicaw", "Yuicaw", "JD Gaming", "CHINA", "Centinela/Flex", False, "t1", 0, ["jdg", "wolves", "taiwan"]),
    _p("crownfisher", "crownfisher", "JD Gaming", "CHINA", "Suplente/Controlador", False, "t2_rising", 1, ["jdg", "china"]),
    # All Gamers (NUEVO)
    _p("jinggg", "Jinggg", "All Gamers", "CHINA", "Duelista", False, "t1_elite", 0, ["all gamers", "paper rex", "prx"]),
    _p("f4ngeer", "f4ngeer", "All Gamers", "CHINA", "Flex/IGL", True, "t1", 0, ["all gamers", "ag", "russia"]),
    _p("shr1mp", "Shr1mp", "All Gamers", "CHINA", "Iniciador", False, "t1", 0, ["all gamers", "ag"]),
    _p("k1ra", "K1ra", "All Gamers", "CHINA", "Controlador", False, "t2_rising", 0, ["all gamers", "ag"]),
    _p("spring", "Spring", "All Gamers", "CHINA", "Centinela/Flex", False, "t1", 0, ["all gamers", "wolves", "taiwan"]),

    # --------------------- AGENTES LIBRES REALES (18) --------------------
    _p("derke", "Derke", "FREE_AGENT", "FREE_AGENT", "Duelista", False, "t1_elite", 0, ["vitality", "fnatic"]),
    _p("less", "Less", "FREE_AGENT", "FREE_AGENT", "Centinela", False, "t1_elite", 0, ["vitality", "loud"]),
    _p("leo", "Leo", "FREE_AGENT", "FREE_AGENT", "Iniciador", False, "t1_elite", 0, ["fnatic"], "1380"),
    _p("demon1", "Demon1", "FREE_AGENT", "FREE_AGENT", "Duelista/Controlador", False, "t1_elite", 0, ["leviatan", "nrg", "eg"]),
    _p("meteor", "Meteor", "FREE_AGENT", "FREE_AGENT", "Centinela/Duelista", False, "t1_elite", 0, ["t1", "gen.g"]),
    _p("cauanzin", "cauanzin", "FREE_AGENT", "FREE_AGENT", "Iniciador", False, "t1", 0, ["loud"]),
    _p("munchkin", "Munchkin", "FREE_AGENT", "FREE_AGENT", "Flex/IGL", True, "t1_elite", 0, ["t1", "gen.g"]),
    _p("saadhak", "saadhak", "FREE_AGENT", "FREE_AGENT", "Flex/IGL", True, "t1_elite", 0, ["kru", "karmine", "loud"]),
    _p("s0m", "s0m", "FREE_AGENT", "FREE_AGENT", "Controlador", False, "t1_elite", 0, ["nrg"]),
    _p("trexx", "trexx", "FREE_AGENT", "FREE_AGENT", "Iniciador", False, "t1", 0, ["liquid", "vitality"]),
    _p("miniboo", "MiniBoo", "FREE_AGENT", "FREE_AGENT", "Duelista", False, "t1", 0, ["liquid", "heretics"]),
    _p("verno", "Verno", "FREE_AGENT", "FREE_AGENT", "Iniciador", False, "t1", 0, ["mibr", "nrg"]),
    _p("sheydos", "sheydos", "FREE_AGENT", "FREE_AGENT", "Flex/Centinela", False, "t1", 0, ["karmine", "koi"]),
    _p("hfmi0dzjc9z7", "hfmi0dzjc9z7", "FREE_AGENT", "FREE_AGENT", "Centinela", False, "t1", 0, ["tyloo"]),
    _p("crazyguy", "crazyguy", "FREE_AGENT", "FREE_AGENT", "Iniciador/IGL", True, "t1", 0, ["gam", "bleed", "rrq"]),
    _p("rarga", "Rarga", "FREE_AGENT", "FREE_AGENT", "Duelista", False, "t1", 0, ["xlg", "xi lai"]),
    _p("jonahp", "JonahP", "FREE_AGENT", "FREE_AGENT", "Flex/Iniciador", False, "t1", 0, ["sentinels", "g2"]),
    _p("reduxx", "Reduxx", "FREE_AGENT", "FREE_AGENT", "Duelista/Flex", False, "t2_rising", 0, ["sentinels", "oxygen"]),
]


# =============================================================================
# 3. OVERRIDES CURADOS (ANCLAS ICÓNICAS / IGLs / PROSPECTOS CON POTENCIAL ÉLITE)
# =============================================================================

OVERRIDES: Dict[str, Dict[str, int]] = {
    "oxy": {"AIM": 96, "FD": 94, "ENT": 93, "POT": 95},
    "aspas": {"AIM": 96, "FD": 95, "CLU": 91, "ENT": 94, "CONF": 94, "CONS": 95, "POT": 96},
    "boaster": {"AIM": 76, "IGL": 96, "CONF": 92},
    "johnqt": {"IGL": 94, "CONF": 92},
    "valyn": {"IGL": 93, "CONF": 90},
    "ethan": {"IGL": 91, "CONF": 94},
    "kingg": {"IGL": 93, "CONF": 91},
    "nats": {"CLU": 93, "IGL": 89, "CONF": 91, "CONS": 91},
    "saadhak": {"IGL": 94, "CONF": 91},
    "munchkin": {"IGL": 91, "CONF": 89},
    "stax": {"IGL": 90, "CONF": 88},
    "mako": {"UTI": 94, "CLU": 92, "IGL": 87, "CONS": 91},
    "forsaken": {"IGL": 87, "CONS": 90},
    "mazino": {"IGL": 88, "UTI": 90, "CONF": 88},
    "alfajer": {"AIM": 95, "CLU": 92, "CONF": 89},
    "something": {"AIM": 95, "FD": 94, "ENT": 94, "CONF": 89},
    "t3xture": {"AIM": 94, "FD": 93, "ENT": 93, "CONF": 90},
    "zmjjkk": {"AIM": 95, "FD": 93, "ENT": 95, "CONF": 89},
    "meiy": {"AIM": 93, "FD": 92, "ENT": 93, "POT": 94},
    "jemkin": {"AIM": 93, "FD": 91, "ENT": 92, "POT": 94},
    "jinggg": {"AIM": 91, "FD": 90, "ENT": 95, "CONF": 88},
    "sugarz3ro": {"UTI": 93, "CLU": 91, "CONS": 90},
    "canezerra": {"CONF": 62, "POT": 95},
    "sayonara": {"CONF": 58, "POT": 96},
    "primmie": {"AIM": 94, "POT": 95},
    "tenz": {"AIM": 90, "FD": 88, "ENT": 88, "CONF": 87},
}


# =============================================================================
# 4. UTILIDADES HTTP & PARSEO VLR.GG (ETAPA FETCH)
# =============================================================================

def create_http_client():
    if cloudscraper is not None:
        return cloudscraper.create_scraper(
            browser={"browser": "chrome", "platform": "windows", "desktop": True}
        )
    if requests is not None:
        sess = requests.Session()
        sess.headers.update(
            {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"}
        )
        return sess
    raise RuntimeError("Instala dependencias con: pip install cloudscraper beautifulsoup4")


def clean_float(text: str, default: float = 0.0) -> float:
    try:
        cleaned = text.replace("%", "").replace(",", "").strip()
        if not cleaned or cleaned in ("-", "—", "N/A"):
            return default
        return float(cleaned)
    except ValueError:
        return default


def normalize_player_url(url: str) -> Tuple[str, Optional[str]]:
    match = re.search(r"/player/(\d+)", url)
    if match:
        pid = match.group(1)
        return f"https://www.vlr.gg/player/{pid}", pid
    return url.split("?")[0], None


def normalize_agent_name(raw_name: str) -> Optional[str]:
    key = re.sub(r"\.(png|svg|webp)$", "", raw_name.strip().lower())
    key = key.split("/")[-1].strip()
    return AGENT_NORMALIZE_MAP.get(key)


def search_player_url(client, target: Dict[str, Any]) -> Tuple[Optional[str], Optional[str], str]:
    """Devuelve (url_base, vlr_id, match_confidence: 'exact_hint'|'exact'|'fallback'|'none')."""
    if target.get("vlr_id"):
        vid = str(target["vlr_id"])
        return f"https://www.vlr.gg/player/{vid}", vid, "pinned_id"

    name = target["n"]
    hints = [h.lower() for h in target.get("hints", [])]
    url_search = f"https://www.vlr.gg/search/?q={name}&type=players"
    resp = client.get(url_search, timeout=18)

    if "/player/" in resp.url:
        base, vid = normalize_player_url(resp.url)
        return base, vid, "direct_redirect"

    soup = BeautifulSoup(resp.text, "html.parser")
    items = soup.select("a[href*='/player/']")
    scored: List[Tuple[int, str, Optional[str], str]] = []

    for item in items:
        href = item.get("href", "")
        if "/player/" not in href:
            continue
        title_el = item.select_one("div.search-item-title")
        desc_el = item.select_one("div.search-item-desc")
        title_txt = title_el.get_text(" ", strip=True) if title_el else ""
        desc_txt = desc_el.get_text(" ", strip=True).lower() if desc_el else ""
        full_txt = f"{title_txt} {desc_txt}".lower()

        score = 0
        exact_nick = title_txt.lower() == name.lower()
        if exact_nick:
            score += 50
        elif name.lower() in title_txt.lower():
            score += 20

        hint_hit = any(h in full_txt for h in hints if len(h) >= 2)
        if hint_hit:
            score += 35

        base, vid = normalize_player_url("https://www.vlr.gg" + href)
        conf = "exact_hint" if (exact_nick and hint_hit) else ("exact" if exact_nick else "fallback")
        scored.append((score, base, vid, conf))

    if not scored:
        return None, None, "none"

    scored.sort(key=lambda x: x[0], reverse=True)
    _, best_url, best_id, best_conf = scored[0]
    return best_url, best_id, best_conf


def parse_stats_table(html: str) -> Optional[Dict[str, Any]]:
    soup = BeautifulSoup(html, "html.parser")
    table = soup.find("table", class_="wf-table") or soup.find("table")
    if not table:
        return None

    rows = table.find_all("tr")
    total_rounds = 0.0
    sum_rating = sum_acs = sum_kd = sum_kast = sum_adr = sum_kpr = sum_apr = 0.0
    sum_cl_pct = 0.0
    cl_rounds_weight = 0.0
    total_fk = total_fd = 0.0
    agent_rounds: Dict[str, float] = {}

    for row in rows:
        cells = row.find_all("td")
        if len(cells) < 16:
            continue

        rounds = clean_float(cells[2].get_text(strip=True), 0.0)
        if rounds <= 0:
            continue

        # Extraer agente desde img alt o src en celda 0
        img = cells[0].find("img")
        if img:
            raw_ag = img.get("alt") or img.get("title") or img.get("src") or ""
            ag_name = normalize_agent_name(raw_ag)
            if ag_name:
                agent_rounds[ag_name] = agent_rounds.get(ag_name, 0.0) + rounds

        rating = clean_float(cells[3].get_text(strip=True), 1.0)
        acs = clean_float(cells[4].get_text(strip=True), 200.0)
        kd = clean_float(cells[5].get_text(strip=True), 1.0)
        kast = clean_float(cells[6].get_text(strip=True), 71.0)
        adr = clean_float(cells[7].get_text(strip=True), 130.0)
        kpr = clean_float(cells[8].get_text(strip=True), 0.70)
        apr = clean_float(cells[9].get_text(strip=True), 0.25)

        # Columna 12 suele ser CL% en VLR.gg (ej. "18%")
        cl_txt = cells[12].get_text(strip=True) if len(cells) > 12 else ""
        if "%" in cl_txt:
            cl_val = clean_float(cl_txt, -1.0)
            if cl_val >= 0:
                sum_cl_pct += cl_val * rounds
                cl_rounds_weight += rounds

        fk = clean_float(cells[14].get_text(strip=True), 0.0)
        fd = clean_float(cells[15].get_text(strip=True), 0.0)

        total_rounds += rounds
        sum_rating += rating * rounds
        sum_acs += acs * rounds
        sum_kd += kd * rounds
        sum_kast += kast * rounds
        sum_adr += adr * rounds
        sum_kpr += kpr * rounds
        sum_apr += apr * rounds
        total_fk += fk
        total_fd += fd

    if total_rounds <= 0:
        return None

    sorted_agents = [
        ag for ag, _ in sorted(agent_rounds.items(), key=lambda kv: kv[1], reverse=True)
    ][:6]

    fk_fd_total = total_fk + total_fd
    return {
        "rounds": int(round(total_rounds)),
        "rating": round(sum_rating / total_rounds, 3),
        "acs": round(sum_acs / total_rounds, 1),
        "kd": round(sum_kd / total_rounds, 3),
        "kast": round(sum_kast / total_rounds, 1),
        "adr": round(sum_adr / total_rounds, 1),
        "kpr": round(sum_kpr / total_rounds, 3),
        "apr": round(sum_apr / total_rounds, 3),
        "cl_pct": round(sum_cl_pct / cl_rounds_weight, 1) if cl_rounds_weight > 0 else None,
        "fkpr": round(total_fk / total_rounds, 4),
        "fdpr": round(total_fd / total_rounds, 4),
        "fk_winrate": round(total_fk / fk_fd_total, 3) if fk_fd_total > 0 else 0.50,
        "agents": sorted_agents,
    }


def fetch_player_windows(client, base_url: str, sleep_sec: float) -> Dict[str, Any]:
    """Descarga ventanas adaptativas: 90d, 180d (si 90d < 220r), 365d (si < 220r) y all."""
    windows: Dict[str, Any] = {}
    recent_enough = False

    for span in ("90d", "180d", "365d", "all"):
        if span in ("180d", "365d") and recent_enough:
            continue
        url = f"{base_url}/?timespan={span}"
        try:
            resp = client.get(url, timeout=18)
            parsed = parse_stats_table(resp.text)
            if parsed:
                windows[span] = parsed
                if span in ("90d", "180d") and parsed["rounds"] >= 220:
                    recent_enough = True
        except Exception as exc:
            windows[f"{span}_error"] = str(exc)
        time.sleep(sleep_sec)

    return windows


def run_fetch(
    cache_path: str,
    sleep_sec: float,
    retry_missing: bool,
    only_filter: Optional[set],
) -> Dict[str, Any]:
    if BeautifulSoup is None:
        raise RuntimeError("Falta beautifulsoup4. Instala con: pip install cloudscraper beautifulsoup4")

    cache: Dict[str, Any] = {"version": DATA_VERSION, "players": {}}
    if os.path.exists(cache_path):
        with open(cache_path, "r", encoding="utf-8") as f:
            cache = json.load(f)
        cache.setdefault("players", {})

    client = create_http_client()
    total = len(TARGETS)
    fetched_now = 0

    for idx, t in enumerate(TARGETS, 1):
        pid = t["id"]
        if only_filter and pid.lower() not in only_filter and t["n"].lower() not in only_filter:
            continue

        existing = cache["players"].get(pid)
        if existing and not only_filter:
            has_data = bool(existing.get("windows", {}).get("all") or existing.get("windows", {}).get("90d"))
            if has_data or not retry_missing:
                continue

        print(f"[{idx:03d}/{total}] Fetching {t['n']} ({t['team']} · {t['reg']})...", end=" ", flush=True)
        try:
            url_base, vlr_id, confidence = search_player_url(client, t)
            if not url_base:
                print("NO ENCONTRADO")
                cache["players"][pid] = {
                    "id": pid,
                    "n": t["n"],
                    "team": t["team"],
                    "reg": t["reg"],
                    "url": None,
                    "vlr_id": None,
                    "match_confidence": "none",
                    "fetched_at": datetime.now(timezone.utc).isoformat(),
                    "windows": {},
                }
            else:
                windows = fetch_player_windows(client, url_base, sleep_sec)
                all_r = windows.get("all", {}).get("rounds", 0)
                rec_r = (
                    windows.get("90d", {}).get("rounds")
                    or windows.get("180d", {}).get("rounds")
                    or windows.get("365d", {}).get("rounds")
                    or 0
                )
                print(f"OK [{confidence}] vlr={vlr_id} · rec={rec_r}r / all={all_r}r")
                cache["players"][pid] = {
                    "id": pid,
                    "n": t["n"],
                    "team": t["team"],
                    "reg": t["reg"],
                    "url": url_base,
                    "vlr_id": vlr_id,
                    "match_confidence": confidence,
                    "fetched_at": datetime.now(timezone.utc).isoformat(),
                    "windows": windows,
                }
            fetched_now += 1
            # Checkpoint inmediato tras cada jugador
            os.makedirs(os.path.dirname(os.path.abspath(cache_path)), exist_ok=True)
            with open(cache_path, "w", encoding="utf-8") as f:
                json.dump(cache, f, indent=2, ensure_ascii=False)
        except KeyboardInterrupt:
            print("\nInterrumpido por el usuario. Checkpoint guardado correctamente.")
            break
        except Exception as exc:
            print(f"ERROR: {exc}")
            time.sleep(max(sleep_sec * 2, 1.5))

    print(f"\nFetch finalizado. Jugadores procesados en esta corrida: {fetched_now} · Cache total: {len(cache['players'])}/{total}")
    return cache


# =============================================================================
# 5. MODELO ESTADÍSTICO OFFLINE (ETAPA COMPUTE)
# =============================================================================

def primary_role(role_str: str) -> str:
    low = role_str.lower()
    if "duelista" in low:
        return "Duelista"
    if "iniciador" in low:
        return "Iniciador"
    if "controlador" in low:
        return "Controlador"
    if "centinela" in low:
        return "Centinela"
    return "Flex"


def clamp_int(val: float, lo: int, hi: int) -> int:
    return int(max(lo, min(hi, round(val))))


def select_blended_metrics(windows: Dict[str, Any]) -> Tuple[Optional[Dict[str, Any]], str, float]:
    """
    Ventana adaptativa offseason-safe + mezcla continua por rondas (Empirical Bayes).
    Retorna (métricas_mezcladas, etiqueta_ventana, varianza_forma).
    """
    w_all = windows.get("all")
    w_rec = None
    rec_label = "all"

    for span in ("90d", "180d", "365d"):
        cand = windows.get(span)
        if cand and cand.get("rounds", 0) >= MIN_WINDOW_ROUNDS:
            w_rec = cand
            rec_label = span
            break

    if not w_rec and not w_all:
        # Si hay una ventana corta (< MIN_WINDOW_ROUNDS), úsala como último recurso
        for span in ("365d", "180d", "90d"):
            if windows.get(span):
                w_all = windows[span]
                rec_label = f"{span}_short"
                break
    if not w_rec and not w_all:
        return None, "none", 0.0

    if w_rec and w_all:
        r_rec = float(w_rec["rounds"])
        weight_rec = r_rec / (r_rec + EB_RECENT_K)
        weight_all = 1.0 - weight_rec

        def blend(key: str, default: float) -> float:
            v1 = w_rec.get(key)
            v2 = w_all.get(key)
            if v1 is None and v2 is None:
                return default
            if v1 is None:
                return float(v2)
            if v2 is None:
                return float(v1)
            return float(v1) * weight_rec + float(v2) * weight_all

        agents = w_rec.get("agents") or w_all.get("agents") or []
        if len(agents) < 4 and w_all.get("agents"):
            for ag in w_all["agents"]:
                if ag not in agents:
                    agents.append(ag)
        agents = agents[:6]

        form_delta = abs(float(w_rec["rating"]) - float(w_all["rating"]))
        merged = {
            "rounds_recent": int(r_rec),
            "rounds_all": int(w_all["rounds"]),
            "rounds_eff": int(round(r_rec + w_all["rounds"] * 0.45)),
            "rating": blend("rating", 1.0),
            "acs": blend("acs", 200.0),
            "kd": blend("kd", 1.0),
            "kast": blend("kast", 71.0),
            "adr": blend("adr", 130.0),
            "kpr": blend("kpr", 0.70),
            "apr": blend("apr", 0.25),
            "cl_pct": blend("cl_pct", 15.0),
            "fkpr": blend("fkpr", 0.10),
            "fdpr": blend("fdpr", 0.10),
            "fk_winrate": blend("fk_winrate", 0.50),
            "agents": agents,
        }
        return merged, f"{rec_label}+all({int(weight_rec*100)}%)", form_delta

    src = w_rec or w_all
    assert src is not None
    merged = {
        "rounds_recent": int(src["rounds"]) if w_rec else 0,
        "rounds_all": int(src["rounds"]),
        "rounds_eff": int(src["rounds"]),
        "rating": float(src.get("rating", 1.0)),
        "acs": float(src.get("acs", 200.0)),
        "kd": float(src.get("kd", 1.0)),
        "kast": float(src.get("kast", 71.0)),
        "adr": float(src.get("adr", 130.0)),
        "kpr": float(src.get("kpr", 0.70)),
        "apr": float(src.get("apr", 0.25)),
        "cl_pct": float(src.get("cl_pct") if src.get("cl_pct") is not None else 15.0),
        "fkpr": float(src.get("fkpr", 0.10)),
        "fdpr": float(src.get("fdpr", 0.10)),
        "fk_winrate": float(src.get("fk_winrate", 0.50)),
        "agents": list(src.get("agents") or [])[:6],
    }
    return merged, rec_label, 0.0


def percentile_ranks(values: Dict[str, float]) -> Dict[str, float]:
    """Asigna percentil [0.0, 1.0] usando rango medio para empates."""
    n = len(values)
    if n <= 1:
        return {k: 0.5 for k in values}
    ordered = sorted(values.items(), key=lambda kv: kv[1])
    out: Dict[str, float] = {}
    i = 0
    while i < n:
        j = i
        while j + 1 < n and math.isclose(ordered[j + 1][1], ordered[i][1], rel_tol=1e-9):
            j += 1
        avg_rank = (i + j) / 2.0
        pct = avg_rank / (n - 1)
        for k_idx in range(i, j + 1):
            out[ordered[k_idx][0]] = pct
        i = j + 1
    return out


# Bandas objetivo por rol para que Duelistas y Soportes tengan distribuciones de OVR equilibradas
ROLE_STAT_BANDS: Dict[str, Dict[str, Tuple[float, float]]] = {
    "Duelista":    {"AIM": (81, 95), "FD": (80, 95), "CLU": (73, 89), "ENT": (82, 96), "UTI": (69, 82)},
    "Flex":        {"AIM": (78, 93), "FD": (75, 90), "CLU": (75, 91), "ENT": (76, 92), "UTI": (76, 91)},
    "Iniciador":   {"AIM": (77, 92), "FD": (71, 86), "CLU": (76, 92), "ENT": (70, 85), "UTI": (81, 96)},
    "Controlador": {"AIM": (77, 92), "FD": (71, 85), "CLU": (78, 93), "ENT": (69, 84), "UTI": (81, 96)},
    "Centinela":   {"AIM": (78, 94), "FD": (73, 88), "CLU": (79, 94), "ENT": (70, 86), "UTI": (76, 92)},
}

# Priors de rol para contracción bayesiana en muestras cortas
ROLE_RAW_PRIORS: Dict[str, Dict[str, float]] = {
    "Duelista":    {"rating": 1.07, "adr": 146.0, "kd": 1.10, "kpr": 0.77, "acs": 225.0, "kast": 71.0, "apr": 0.21, "cl_pct": 14.5, "fkpr": 0.155, "fk_wr": 0.52},
    "Flex":        {"rating": 1.03, "adr": 136.0, "kd": 1.04, "kpr": 0.72, "acs": 208.0, "kast": 72.5, "apr": 0.28, "cl_pct": 15.0, "fkpr": 0.115, "fk_wr": 0.50},
    "Iniciador":   {"rating": 1.01, "adr": 128.0, "kd": 1.00, "kpr": 0.67, "acs": 192.0, "kast": 74.0, "apr": 0.34, "cl_pct": 15.5, "fkpr": 0.085, "fk_wr": 0.49},
    "Controlador": {"rating": 1.01, "adr": 127.0, "kd": 1.01, "kpr": 0.67, "acs": 191.0, "kast": 74.5, "apr": 0.34, "cl_pct": 16.0, "fkpr": 0.080, "fk_wr": 0.49},
    "Centinela":   {"rating": 1.03, "adr": 134.0, "kd": 1.05, "kpr": 0.71, "acs": 200.0, "kast": 73.0, "apr": 0.23, "cl_pct": 16.5, "fkpr": 0.095, "fk_wr": 0.51},
}


def sim_ovr(stats: Dict[str, int]) -> float:
    return (
        stats["AIM"] * 0.35
        + stats["FD"] * 0.18
        + stats["CLU"] * 0.15
        + stats["ENT"] * 0.15
        + stats["UTI"] * 0.17
    )


def run_compute(cache_path: str, output_path: str) -> Dict[str, Any]:
    if not os.path.exists(cache_path):
        raise FileNotFoundError(
            f"No existe la caché cruda '{cache_path}'. Ejecuta primero: python scripts/scraper_vlr_v2.py --mode fetch"
        )

    with open(cache_path, "r", encoding="utf-8") as f:
        cache = json.load(f)
    cached_players: Dict[str, Any] = cache.get("players", {})

    # 1. Calcular índices compuestos brutos con Empirical Bayes y factor regional
    raw_by_role: Dict[str, Dict[str, Dict[str, float]]] = {
        role: {"AIM": {}, "FD": {}, "CLU": {}, "ENT": {}, "UTI": {}, "CONS": {}}
        for role in ROLE_STAT_BANDS
    }
    prepared: Dict[str, Dict[str, Any]] = {}
    review_alerts: List[str] = []

    for t in TARGETS:
        pid = t["id"]
        role = primary_role(t["r"])
        prior = ROLE_RAW_PRIORS[role]
        entry = cached_players.get(pid, {})
        merged, span_label, form_delta = select_blended_metrics(entry.get("windows", {}))

        if merged is None:
            review_alerts.append(f"[SIN DATOS VLR] {t['n']} ({t['team']} · {t['reg']}) -> usando prior de rol/tier")
            m = {
                "rounds_eff": 0,
                "rounds_recent": 0,
                "rounds_all": 0,
                "rating": prior["rating"],
                "adr": prior["adr"],
                "kd": prior["kd"],
                "kpr": prior["kpr"],
                "acs": prior["acs"],
                "kast": prior["kast"],
                "apr": prior["apr"],
                "cl_pct": prior["cl_pct"],
                "fkpr": prior["fkpr"],
                "fdpr": prior["fkpr"],
                "fk_winrate": prior["fk_wr"],
                "agents": [],
            }
        else:
            r_eff = float(merged["rounds_eff"])
            w_obs = r_eff / (r_eff + EB_PRIOR_K)
            w_pri = 1.0 - w_obs
            m = {
                "rounds_eff": int(r_eff),
                "rounds_recent": merged["rounds_recent"],
                "rounds_all": merged["rounds_all"],
                "rating": merged["rating"] * w_obs + prior["rating"] * w_pri,
                "adr": merged["adr"] * w_obs + prior["adr"] * w_pri,
                "kd": merged["kd"] * w_obs + prior["kd"] * w_pri,
                "kpr": merged["kpr"] * w_obs + prior["kpr"] * w_pri,
                "acs": merged["acs"] * w_obs + prior["acs"] * w_pri,
                "kast": merged["kast"] * w_obs + prior["kast"] * w_pri,
                "apr": merged["apr"] * w_obs + prior["apr"] * w_pri,
                "cl_pct": merged["cl_pct"] * w_obs + prior["cl_pct"] * w_pri,
                "fkpr": merged["fkpr"] * w_obs + prior["fkpr"] * w_pri,
                "fdpr": merged["fdpr"] * w_obs + prior["fkpr"] * w_pri,
                "fk_winrate": merged["fk_winrate"] * w_obs + prior["fk_wr"] * w_pri,
                "agents": merged["agents"],
            }
            if entry.get("match_confidence") == "fallback":
                review_alerts.append(f"[REVISAR HOMÓNIMO] {t['n']} ({t['team']}) -> {entry.get('url')}")
            elif r_eff < 150:
                review_alerts.append(f"[MUESTRA BAJA {int(r_eff)}r] {t['n']} ({t['team']})")

        reg_mult = REGION_STRENGTH_FACTOR.get(t["reg"], 1.0)
        tier_mult = TIER_RAW_FACTOR.get(t["tier"], 1.0)
        eff_mult = reg_mult * tier_mult

        # Índices compuestos calibrados por región y tier
        aim_raw = ((m["rating"] * 45.0) + (m["adr"] * 0.22) + (m["kd"] * 18.0) + (m["kpr"] * 22.0)) * eff_mult
        fd_raw = ((m["fkpr"] * 170.0) + (m["fk_winrate"] * 38.0) - (m["fdpr"] * 45.0)) * eff_mult
        clu_raw = ((m["cl_pct"] * 1.45) + (m["kast"] * 0.65) + (m["rating"] * 22.0)) * eff_mult
        ent_raw = ((m["acs"] * 0.16) + (m["fkpr"] * 145.0) + (m["kpr"] * 18.0)) * eff_mult
        uti_raw = ((m["apr"] * 115.0) + (m["kast"] * 0.72)) * (0.5 + 0.5 * eff_mult)
        cons_raw = (m["kast"] * 1.15) - (form_delta * 30.0)

        raw_by_role[role]["AIM"][pid] = aim_raw
        raw_by_role[role]["FD"][pid] = fd_raw
        raw_by_role[role]["CLU"][pid] = clu_raw
        raw_by_role[role]["ENT"][pid] = ent_raw
        raw_by_role[role]["UTI"][pid] = uti_raw
        raw_by_role[role]["CONS"][pid] = cons_raw

        prepared[pid] = {
            "target": t,
            "role": role,
            "metrics": m,
            "span": span_label,
            "entry": entry,
        }

    # 2. Calcular percentiles por rol
    pct_by_role: Dict[str, Dict[str, Dict[str, float]]] = {}
    for role, metrics_dict in raw_by_role.items():
        pct_by_role[role] = {stat: percentile_ranks(vals) for stat, vals in metrics_dict.items()}

    # 3. Mapear percentiles a atributos finales del simulador (con offset por tier + overrides)
    players_out: Dict[str, Any] = {}
    team_ovrs: Dict[str, List[float]] = {}
    reg_ovrs: Dict[str, List[float]] = {}

    for pid, ctx in prepared.items():
        t = ctx["target"]
        role = ctx["role"]
        m = ctx["metrics"]
        entry = ctx["entry"]
        tier_off = TIER_COMP_OFFSET.get(t["tier"], 0.0)
        bands = ROLE_STAT_BANDS[role]

        def map_stat(stat_key: str) -> int:
            lo, hi = bands[stat_key]
            pct = pct_by_role[role][stat_key][pid]
            # Curva suave con ligera compresión en extremos
            curved = lo + (hi - lo) * (0.15 * pct + 0.85 * (pct ** 0.92))
            return clamp_int(curved + tier_off, 68, 96)

        aim_v = map_stat("AIM")
        fd_v = map_stat("FD")
        clu_v = map_stat("CLU")
        ent_v = map_stat("ENT")
        uti_v = map_stat("UTI")

        cons_pct = pct_by_role[role]["CONS"][pid]
        cons_v = clamp_int(71.0 + 21.0 * cons_pct + tier_off * 0.7, 62, 95)

        if t["is_igl"]:
            igl_base = 88.0 if t["tier"] == "t1_elite" else (85.0 if t["tier"] == "t1" else 82.0)
            igl_v = clamp_int(igl_base + (pct_by_role[role]["UTI"][pid] - 0.5) * 8.0, 81, 96)
        else:
            igl_v = clamp_int(58.0 + 16.0 * pct_by_role[role]["UTI"][pid], 56, 76)

        conf_base = 86.0 if t["tier"] == "t1_elite" else (80.0 if t["tier"] == "t1" else 71.0)
        conf_v = clamp_int(conf_base + (pct_by_role[role]["AIM"][pid] - 0.5) * 10.0, 54, 95)

        # Modelo de potencial: las promesas T2 con alto percentil tienen techo alto
        base_ovr = (aim_v * 0.35 + fd_v * 0.18 + clu_v * 0.15 + ent_v * 0.15 + uti_v * 0.17)
        if t["tier"] == "t2_rising":
            pot_v = clamp_int(base_ovr + 6.5 + 4.0 * pct_by_role[role]["AIM"][pid], 81, 95)
        elif t["tier"] == "t1_elite":
            pot_v = clamp_int(base_ovr + 2.5, 84, 96)
        else:
            pot_v = clamp_int(base_ovr + 3.5, 80, 94)

        stats: Dict[str, int] = {
            "AIM": aim_v,
            "FD": fd_v,
            "CLU": clu_v,
            "ENT": ent_v,
            "UTI": uti_v,
            "IGL": igl_v,
            "CONF": conf_v,
            "CONS": cons_v,
            "POT": pot_v,
        }

        if pid in OVERRIDES:
            stats.update(OVERRIDES[pid])

        ovr_final = round(sim_ovr(stats), 2)
        if t["team"] != "FREE_AGENT" and t["sub"] == 0:
            team_ovrs.setdefault(t["team"], []).append(ovr_final)
            reg_ovrs.setdefault(t["reg"], []).append(ovr_final)

        players_out[pid] = {
            "id": pid,
            "n": t["n"],
            "team": t["team"],
            "reg": t["reg"],
            "r": t["r"],
            "sub": t["sub"],
            "is_igl": t["is_igl"],
            "tier": t["tier"],
            **stats,
            "OVR": ovr_final,
            "_agents": m["agents"],
            "_meta": {
                "vlr_id": entry.get("vlr_id"),
                "url": entry.get("url"),
                "match_confidence": entry.get("match_confidence", "none"),
                "window": ctx["span"],
                "rounds_eff": m["rounds_eff"],
                "rounds_recent": m["rounds_recent"],
                "rounds_all": m["rounds_all"],
                "rating_vlr": round(m["rating"], 2),
                "acs_vlr": round(m["acs"], 1),
                "kast_vlr": round(m["kast"], 1),
                "adr_vlr": round(m["adr"], 1),
                "cl_pct_vlr": round(m["cl_pct"], 1),
            },
        }

    # 4. Resumen por equipo y región + Backtest de cordura
    team_summary = {
        tm: round(sum(vals) / len(vals), 2)
        for tm, vals in sorted(team_ovrs.items(), key=lambda kv: sum(kv[1]) / len(kv[1]), reverse=True)
    }
    region_summary = {
        rg: round(sum(vals) / len(vals), 2)
        for rg, vals in reg_ovrs.items()
    }

    output_doc = {
        "dataVersion": DATA_VERSION,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "calibration": {
            "regionStrengthFactor": REGION_STRENGTH_FACTOR,
            "tierCompOffset": TIER_COMP_OFFSET,
            "ebRecentK": EB_RECENT_K,
            "ebPriorK": EB_PRIOR_K,
        },
        "summary": {
            "totalPlayers": len(players_out),
            "clubs": len(team_summary),
            "regionAvgOvr": region_summary,
            "teamOvrRanking": team_summary,
            "reviewAlertsCount": len(review_alerts),
            "reviewAlerts": review_alerts,
        },
        "players": players_out,
    }

    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(output_doc, f, indent=2, ensure_ascii=False)

    print(f"\n=== COMPUTE COMPLETADO -> {output_path} ===")
    print(f"Jugadores procesados: {len(players_out)} ({len(team_summary)} clubes + Agentes Libres)")
    print("\nPromedio OVR titulares por región:")
    for rg, avg in region_summary.items():
        print(f"  - {rg:8s}: {avg:.2f}")

    print("\nTop 10 clubes por OVR titular estimado:")
    for rank, (tm, ovr) in enumerate(list(team_summary.items())[:10], 1):
        print(f"  {rank:2d}. {tm:18s} -> OVR {ovr:.2f}")

    print("\nBottom 6 clubes por OVR titular estimado:")
    for tm, ovr in list(team_summary.items())[-6:]:
        print(f"      {tm:18s} -> OVR {ovr:.2f}")

    if review_alerts:
        print(f"\nAlertas de revisión ({len(review_alerts)}) — revisa homónimos o muestras bajas:")
        for al in review_alerts[:20]:
            print(f"  ! {al}")
        if len(review_alerts) > 20:
            print(f"  ... y {len(review_alerts) - 20} más en summary.reviewAlerts dentro del JSON.")

    return output_doc


def main() -> None:
    parser = argparse.ArgumentParser(description="VCT SIM 2027 · Scraper & Calibrador VLR v2")
    parser.add_argument(
        "--mode",
        choices=("fetch", "compute", "all"),
        default="all",
        help="Etapa a ejecutar: fetch (descarga cruda), compute (fórmulas offline), all (ambas).",
    )
    parser.add_argument(
        "--cache",
        default="scripts/vlr_raw_cache.json",
        help="Ruta del archivo de caché cruda (checkpoint reanudable).",
    )
    parser.add_argument(
        "--output",
        default="vlr_sim_stats.json",
        help="Ruta del archivo JSON final de métricas calibradas.",
    )
    parser.add_argument(
        "--sleep",
        type=float,
        default=0.7,
        help="Pausa en segundos entre peticiones HTTP a VLR.gg (default 0.7s).",
    )
    parser.add_argument(
        "--retry-missing",
        action="store_true",
        help="Reintentar jugadores que fallaron o quedaron sin datos en la caché.",
    )
    parser.add_argument(
        "--only",
        type=str,
        default="",
        help="Lista separada por comas de IDs o nicks específicos a descargar (ej. 'nAts,Meiy,dgzin').",
    )
    args = parser.parse_args()

    only_set = {x.strip().lower() for x in args.only.split(",") if x.strip()} if args.only else None

    if args.mode in ("fetch", "all"):
        run_fetch(args.cache, args.sleep, args.retry_missing, only_set)
    if args.mode in ("compute", "all"):
        run_compute(args.cache, args.output)


if __name__ == "__main__":
    main()
