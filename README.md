# Nivel

MVP para la Hackatón Innóvate Grupo EPM 2026, reto del Índice de Comportamiento Energético (ICE).

Nivel convierte el consumo hora a hora de cada hogar en dos cosas:

- **Para la familia**, una app de celular con Chigüi, un chigüiro cuyo embalse sube cuando el hogar saca consumo de la hora pico (6 a 10 p. m.). Incluye la casa en corte hora por hora, la factura, un reto de barrio y beneficios.
- **Para EPM**, un panel con el ICE de cada hogar, búsqueda en lenguaje natural, ficha por cliente con riesgo de mora y ofertas, mapa de barrios, simulador de El Niño con intervalos y diseño de un piloto A/B.

También trae un modo demo para el pitch (`/demo`) y una pantalla para tablet (`/tablet/:id`).

## Los datos no están en este repositorio

Las reglas del reto no permiten subir sus datos a servicios externos sin autorización. Por eso este repositorio solo tiene el código: `public/data/`, `nivel.html`, `notebook/salidas/` y el notebook ejecutado están en `.gitignore`. Para correr la app hace falta una copia local de los datos del reto (`consumos.csv`, `facturas.csv`, `fecha_pago.csv`, `dias_mora.csv`, `cuentas.csv`).

## Cómo correrlo

```bash
npm install
npm run datos -- ~/ruta/a/datos-reto   # escribe public/data/hogares.json (por defecto lee ~/Downloads/datos-reto)
npm run dev                            # http://localhost:5180
```

`npm run html` arma `nivel.html`, un solo archivo con la app y los datos adentro que abre con doble clic. Es solo para uso local.

## Notebook

`notebook/generar.py` arma el notebook del reto: ETL, variables, modelo de mora validado por hogar y en el tiempo, ICE con análisis de sensibilidad de los pesos, arquetipos e impacto ante El Niño con intervalos del 90 %.

```bash
python3 -m venv .venv && .venv/bin/pip install pandas numpy scikit-learn matplotlib nbformat nbclient jupyter
.venv/bin/python notebook/generar.py
cd notebook && ../.venv/bin/jupyter nbconvert --to notebook --execute --inplace nivel_ice_mora.ipynb
cd .. && npm run datos                 # la app toma el riesgo, el ICE y El Niño del notebook
```

## Portafolio por hogar

Cada hogar recibe hasta 3 productos del portafolio de EPM del reto (EFICIENCIA, SOLAR, SOLAR_COMUNITARIA, SOLAR_BATERIAS, EPM_A_TU_PUERTA, PREPAGO), ordenados por un puntaje de 0 a 100 y justificados con señales de sus datos: riesgo de mora, consumo frente a los demás hogares, consumo de día y en hora pico, energía entregada a la red, energía reactiva y regularidad. Las reglas, la matriz de puntajes y un análisis de sensibilidad están en la sección 9 del notebook, que escribe `notebook/salidas/portafolio_hogares.csv`; la app toma el portafolio de ahí. `scripts/build-data.mjs` tiene las mismas reglas como respaldo si no se ha corrido el notebook.

## Qué es real, estimado o simulado

Cada cifra de la app lleva una etiqueta de origen. Los barrios y la ubicación de los hogares en el mapa son simulados, porque el reto no trae direcciones. El reparto del consumo por cuarto se infiere de la forma de la curva; no viene de medidores por aparato.

## Uso de inteligencia artificial

El código de la app y del notebook se escribió con ayuda de Claude (Anthropic), un asistente de IA que trabajó en el computador del equipo. Para escribir el código, Claude leyó partes de los datos (encabezados, muestras y resultados del notebook). Los datos no se subieron a este repositorio ni a ningún otro servicio. La búsqueda en lenguaje natural del panel funciona con reglas locales. La voz de Chigüi es Supertonic 2 (modelo de voz abierto, licencia OpenRAIL), que corre dentro del navegador con Transformers.js: la primera vez se bajan el motor (jsDelivr) y el modelo (Hugging Face, unos 260 MB) y quedan en caché; el texto que lee Chigüi nunca sale del computador. Si la voz no carga, la app usa la voz del sistema.

## Tecnología

Vite, React, TypeScript y React Router. Fuentes Fredoka y Figtree. Notebook en Python con pandas, scikit-learn y matplotlib.
