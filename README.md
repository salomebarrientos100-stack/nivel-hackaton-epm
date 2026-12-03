# Nivel

**Lo que no gastas a las 8 p. m. se queda en el embalse.**

MVP para la Hackatón Innóvate Grupo EPM 2026, reto del Índice de Comportamiento Energético (ICE).

Nivel toma el consumo hora a hora de cada hogar, sus facturas y su historia de pago, y los convierte en dos productos:

- **Para la familia**, una app de celular protagonizada por **Chigüi**, un chigüiro que vive en un embalse. El agua sube cuando el hogar saca consumo de la hora pico (6 a 10 p. m.). La app le dice a la familia cuánto ahorra en pesos y en litros de agua, le muestra su casa por dentro hora por hora, le anticipa la factura y la pone a competir con su barrio.
- **Para EPM**, un panel con el ICE de cada hogar y una búsqueda en lenguaje natural ("hogares en mora con mucho consumo en la noche"). Incluye la ficha de cada cliente con su riesgo de mora y los productos que conviene ofrecerle, un mapa por barrios, un simulador del aporte ante El Niño con intervalos de confianza y el diseño de un piloto A/B para medir si la app funciona.

Detrás de las dos hay un notebook en Python. Va de los datos puros del reto a las cifras que muestra la app: limpieza, modelo de mora validado, ICE con análisis de sensibilidad, arquetipos de consumo, impacto ante El Niño y portafolio por hogar.

**Ábrela en la web: [nivel-epm.vercel.app](https://nivel-epm.vercel.app).** Desde ahí se entra a la app del hogar (por ejemplo [/hogar/H15/hoy](https://nivel-epm.vercel.app/hogar/H15/hoy)) y al panel de EPM ([/epm](https://nivel-epm.vercel.app/epm)).

> El repositorio tiene el código y el notebook con sus resultados. Los archivos CSV del reto no están aquí. La versión web usa los datos del reto.

## Contenido

- [La idea](#la-idea)
- [Recorrido por la app](#recorrido-por-la-app)
- [La app del hogar](#la-app-del-hogar)
- [La pantalla de la casa (tablet)](#la-pantalla-de-la-casa-tablet)
- [El panel de EPM](#el-panel-de-epm)
- [La demo guiada del pitch](#la-demo-guiada-del-pitch)
- [Cómo funciona por dentro](#cómo-funciona-por-dentro)
- [El notebook](#el-notebook)
- [Qué es real, estimado, simulado o propuesta](#qué-es-real-estimado-simulado-o-propuesta)
- [Privacidad](#privacidad)
- [Cómo correrlo](#cómo-correrlo)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Limitaciones](#limitaciones)
- [Uso de inteligencia artificial](#uso-de-inteligencia-artificial)
- [Tecnología](#tecnología)

## La idea

En Colombia, la mayor parte de la energía sale de embalses. En la hora pico de la noche todos los hogares prenden lo mismo a la vez, y el sistema tiene que responder con la generación más cara. Con El Niño, el agua de los embalses escasea. Cada kWh que un hogar saca de la hora pico es agua que se queda en el embalse.

El problema es que a una familia "kWh" no le dice nada, y que EPM no sabe a qué hogares llamar primero. Nivel resuelve las dos cosas con el mismo índice:

1. **El ICE** resume en un número de 0 a 100 cómo se comporta un hogar. Mira cuánto usa la hora pico, cuánto consume frente a los demás, qué tan parejo es su consumo y cómo paga.
2. **Para la familia**, ese comportamiento se ve como el embalse de Chigüi y como pesos y litros, nunca como kilovatios sueltos.
3. **Para EPM**, el ICE se vuelve una lista de a quién llamar, con qué oferta y con qué mensaje.

## Recorrido por la app

La página de inicio (`/`) es un portal con dos puertas: **Soy un hogar** y **Soy EPM**. También enlaza la demo guiada y la pantalla para tablet. Al lado está Chigüi y la curva de consumo promedio de los hogares del reto, donde se ve el pico de las 8 p. m.

| Ruta | Qué es |
|---|---|
| `/` | Portal de entrada |
| `/hogar` | Entrada del hogar con su número de cuenta |
| `/hogar/:id/hoy` | Inicio del hogar: Chigüi, la hora y el ahorro |
| `/hogar/:id/casa` | La casa por dentro, hora por hora |
| `/hogar/:id/factura` | Próxima factura e historial |
| `/hogar/:id/barrio` | Reto entre barrios |
| `/hogar/:id/beneficios` | Descuento por hora pico, paneles y productos recomendados |
| `/tablet/:id` | Pantalla fija para la casa |
| `/epm` | Tabla del ICE y búsqueda en lenguaje natural |
| `/epm/hogar/:id` | Ficha de un hogar |
| `/epm/mapa` | Mapa de barrios |
| `/epm/nino` | Simulador del aporte ante El Niño |
| `/epm/piloto` | Diseño del piloto A/B |
| `/demo?h=H15` | Demo guiada para el pitch |

Muchas pantallas guardan su estado en la dirección (la búsqueda en `?q=`, los supuestos de El Niño, la métrica del mapa en `?m=`). Así se puede compartir o volver a abrir una vista exacta.

## La app del hogar

Está pensada para el celular: una columna, barra de pestañas abajo y el micrófono de Chigüi siempre a mano.

### Entrada sin registro

El hogar entra con su número de cuenta, sin contraseña ni formulario. En producción llegaría desde el enlace del mensaje de WhatsApp de EPM o desde el código QR de la factura. En el MVP se elige una de las cuentas del reto, y hay accesos rápidos a cuatro hogares de ejemplo.

### Hoy

Es la pantalla principal y gira alrededor de una pregunta: *¿qué pasa si apago lo que no necesito a esta hora?*

- **Un control de la hora (0 a 23)**: arranca en la hora real del reloj y se puede mover. La pantalla se pone naranja en la hora pico.
- **Chigüi y su embalse**: el nivel del agua muestra cómo va el hogar y cuánto subiría si apagara lo evitable a la hora elegida (por ejemplo, "Embalse 40 % → 55 % si apagas"). Chigüi cambia de ánimo: feliz, atento, preocupado en la hora pico, dormido de madrugada y triste si el agua baja.
- **El ahorro en pesos**: cuánto ahorra al mes si lo hace todos los días, cuánto cada vez y cuánto si lo sostiene hasta las 10 p. m.
- **"A quién salvas en un mes"**: el mismo ahorro traducido a cosas que se entienden:
  - litros de agua que se quedan en el embalse de Chigüi;
  - horas de nevera y router de una vecina;
  - horas pico de otro hogar del reto.
- **Tu día, hora por hora**: la curva del último día medido contra el promedio del año del hogar. Si tiene paneles, también muestra la energía que entregó a la red.
- **Una franja con el ICE**: el número, el segmento y el subíndice donde el hogar puede subir más.

Si a esa hora la casa ya está en su mínimo (solo queda lo que nunca se apaga), la app lo dice y sugiere probar con las 8 p. m.

### Pregúntale a Chigüi

Un botón de micrófono, siempre visible, abre a Chigüi. Se le puede hablar (reconocimiento de voz del navegador, en español de Colombia) o escribir. Chigüi contesta con datos del propio hogar y lee la respuesta en voz alta. Entiende preguntas como:

| Pregunta | Qué responde |
|---|---|
| "¿Cuánto ahorro si apago?" | Pesos de esta hora y litros que quedan en el embalse |
| "¿Cuánto estoy gastando ahora?" | kWh y pesos de esta hora; si es hora pico |
| "¿Cuánto será mi factura?" | Predicción de la próxima factura y facturas pendientes |
| "¿Cómo va mi barrio?" | Puesto del barrio en el reto |
| "¿Qué es la hora pico?" | Explicación sencilla de las 6 a 10 p. m. y El Niño |
| "¿Me sirven paneles?" | Si el techo es candidato, con kWp y ahorro al mes |
| "¿Cómo voy?" / "mi ICE" | Su índice y qué puede mejorar |
| "Dame un consejo" | El primer producto recomendado y por qué |

La voz de Chigüi es un modelo de voz abierto que corre dentro del navegador (ver [Voz](#voz-de-chigüi)).

### Mi casa

La casa del hogar en corte, con dos pisos y un techo. Cada cuarto se ilumina según lo que consume a la hora elegida, y un sol o una luna recorren el cielo.

- **Reproducir el día**: anima las 24 horas. También se puede mover la hora a mano.
- **Cuartos**: cocina, sala, baño, alcobas y techo solar. Al tocar uno se ven sus kWh a esa hora, sus kWh y pesos al mes y qué lo explica.
- **Tu perfil**: el arquetipo de consumo del hogar (nocturno, diurno, matutino o parejo), explicado en una frase.
- **Tu índice de energía**: los cuatro subíndices del ICE con su barra (hora pico, consumo, regularidad y pagos).
- **Mapa de calor**: consumo promedio por hora y por mes, para ver cómo cambia el día a lo largo del año.

El reparto por cuartos **no** viene de medidores por aparato: se lee de la forma de la curva (ver [Señales de uso](#señales-de-uso-desagregación-ligera)).

### Factura

- **La próxima factura**, estimada con el consumo diario del hogar por 30 días al precio de sus últimas facturas, comparada con el promedio de las tres últimas.
- **Alerta de facturas pendientes**, con la opción de dividir el pago o pasarse a prepago antes de que crezcan los intereses.
- **Historial**: barras de las últimas 12 facturas (las pendientes en naranja) y una tabla con fecha, valor, kWh, estado y días de atraso.

### Barrio

Un reto colectivo entre barrios: gana el que más baja su consumo de 6 a 10 p. m. frente a las cuatro semanas anteriores, y el premio propuesto es arreglar el parque del barrio. La pantalla muestra:

- la tabla de barrios con su cambio porcentual;
- el aporte de la casa;
- el de cada vecino del mismo barrio.

Los datos del reto no traen dirección, así que **los barrios son simulados** y la app lo dice en pantalla.

### Beneficios

- **Descuento por hora pico (propuesta)**: con un control, el hogar elige qué porcentaje de su consumo de punta movería a otra hora. La app calcula los kWh movidos al mes y un descuento del 15 % sobre su valor. Chigüi se alegra y el embalse sube a medida que el porcentaje crece.
- **Paneles solares**: si el hogar es candidato, muestra el tamaño sugerido del sistema (kWp), el ahorro al mes y un botón para pedir la visita de EPM. Si ya tiene paneles, le explica que es un aliado ante El Niño.
- **Lo que te recomendamos**: hasta tres productos del portafolio de EPM, en orden, cada uno con lo que se vio en sus datos.

## La pantalla de la casa (tablet)

`/tablet/:id` es una pantalla horizontal pensada para quedarse encendida en la casa, por ejemplo en la cocina (propuesta: instalada por EPM). Muestra:

- el reloj, que se actualiza cada 30 segundos;
- si es hora pico;
- a Chigüi con su embalse;
- la curva del último día medido;
- hasta cuatro alertas que cambian con la hora:
  - cuánto falta para la hora pico, o cuánto ahorra apagando si ya empezó;
  - facturas pendientes;
  - si sus noches gastan más que las de los vecinos;
  - cómo va su barrio en el reto;
  - si su techo sirve para paneles.

## El panel de EPM

Pensado para un analista en computador: barra superior con las cuatro secciones y tablas densas.

### Hogares e ICE (búsqueda en lenguaje natural)

El analista escribe o dicta lo que busca en español, y el panel lo convierte en **filtros visibles**: muestra en fichas exactamente qué entendió y en qué orden ordena, para que nunca haya una caja negra. Reconoce, entre otros:

| Se puede pedir | Filtro que aplica |
|---|---|
| punta, pico, noche, "6 a 10" | Mucho consumo en punta (tercio más alto); ordena por kW que puede mover |
| poca punta | Poco consumo en punta |
| pagan bien, al día, bajo riesgo | Riesgo de pago menor que 35 |
| mora, deben, atrasados, cartera | Riesgo de pago de 50 o más; ordena por riesgo |
| paneles, solar | Candidatos a paneles; ordena por ahorro solar |
| ya tienen paneles, inyectan, excedentes | Ya entregan energía a la red |
| nevera, permanente, standby | Consumo permanente mayor que 100 W |
| ducha, cargas fuertes | Muchas horas con cargas fuertes |
| alto consumo, gastan mucho | Consumo diario en el tercio más alto |
| eficientes, mejorables, prioritarios | Segmento del ICE |
| variable, inestable | Consumo irregular de un día a otro |
| nocturno, diurno, matutino, parejo | Arquetipo de consumo |
| el nombre de un barrio | Barrio (simulado) |
| "ICE mayor que 60", "ICE menor que 40" | Umbral de ICE |
| "los 5 mejores…", "tres hogares…" | Límite de resultados |

Trae frases de ejemplo para tocar. Encima de la tabla hay tres cifras de resumen:

- el ICE promedio;
- cuántos hogares tienen riesgo de pago alto;
- cuánto ahorrarían al mes los candidatos a paneles.

La tabla muestra, para cada hogar:

- ICE con su barra
- segmento
- perfil de consumo
- kWh al día
- % en punta
- riesgo de pago
- primera oferta

Cada fila abre la ficha del hogar.

En el MVP la búsqueda funciona con **reglas locales** (nada sale del computador). En producción, un modelo de lenguaje produciría los mismos filtros estructurados, y el analista seguiría viendo qué se aplicó.

### Ficha del hogar

Todo lo que EPM necesita para decidir sobre un cliente:

- **Encabezado**: cuenta, arquetipo, kWh al día, % en punta, días medidos, ICE y segmento. Tiene enlaces para ver la app como la vería el hogar y para abrir su pantalla de tablet.
- **Subíndices** del ICE.
- **Señales de uso al mes**: consumo permanente, consumo de noche (6 a 11 p. m.), cargas fuertes cortas y resto, en kWh y pesos. Si aplica, también lo entregado a la red. Incluye un **balance de energía**: qué parte de lo medido explican las señales, y un aviso si sumaran más que lo medido.
- **Curvas**: entre semana contra fin de semana, y el mapa de calor por hora y mes.
- **Portafolio sugerido**: hasta tres productos con su código, prioridad, puntaje de 0 a 100, las señales que lo justifican y el ahorro esperado.
- **Pagos**:
  - facturas, pagadas tarde y pendientes;
  - mora más larga y facturas en mora;
  - factura promedio y precio del kWh;
  - riesgo de pago, con la fuente de ese riesgo.
- **Mensaje de WhatsApp** que recibiría el hogar, armado con su ficha. A un hogar con riesgo alto se le ofrece dividir la factura o pasarse a prepago. A los demás se les dice su índice y cuánto ahorrarían moviendo la plancha o la ducha antes de las 6 p. m.

### Mapa de barrios

Un mapa esquemático con cuatro barrios a lado y lado de una quebrada (no son lugares reales). Cada hogar es un punto que se puede colorear por:

- **ICE**;
- **kW movibles** (la potencia que puede sacar de la hora pico);
- **riesgo de pago**.

Los barrios se tiñen con el promedio de sus hogares. Los hogares con paneles llevan un anillo. Al pasar sobre un punto se ve su resumen, y al tocarlo se abre su ficha. Abajo hay una tabla por barrio con hogares, ICE promedio, kW movibles y hogares en riesgo.

### Aporte ante El Niño

Un simulador con cinco supuestos que se mueven con controles:

- hogares que adoptan Nivel;
- parte de la punta que mueven;
- ahorro por ver su consumo;
- alza de la tarifa por El Niño;
- clientes residenciales a los que se extrapola (por defecto, un millón).

Con cada cambio recalcula cuatro cifras, **cada una con su intervalo del 90 %**:

1. **MW evitados en la hora pico.**
2. **GWh ahorrados al año**, también expresados en millones de m³ de agua que se quedan en los embalses.
3. **Clientes en alto riesgo de mora** (probabilidad de 50 % o más según el modelo).
4. **Millones de pesos al mes** que el alza les suma a las facturas de esos clientes: la cartera expuesta.

Debajo, **"A quién llamar primero"**: los hogares ordenados de más a menos kW movibles, con la curva acumulada y cuántos hogares bastan para lograr la mitad de la potencia que se puede mover.

### Piloto con usuarios

Cómo comprobar que la app cambia el consumo, en vez de solo estimarlo:

1. **Sortear**: dentro de cada segmento del ICE, la mitad recibe Nivel.
2. **Medir antes**: cuatro semanas sin intervenir.
3. **Intervenir**: ocho semanas con Chigüi, mensajes, reto de barrio y descuento.
4. **Comparar**: diferencia en diferencias del consumo de punta, la mora y la factura.

Un control fija el efecto mínimo que se quiere detectar, y el panel calcula cuántos hogares hacen falta por grupo con la variación real de la muestra (confianza del 95 %, poder del 80 %). La sección de resultados queda lista para cuando el piloto tenga datos.

## La demo guiada del pitch

`/demo?h=H15` cuenta la historia de un hogar en 12 diapositivas, todas armadas con datos reales:

1. La idea
2. El pico de las 8 p. m.
3. Conozca al hogar
4. Su índice de energía
5. Su casa por dentro
6. Su riesgo de pago
7. Qué le ofrece EPM
8. El mensaje de WhatsApp
9. Lo que ve la familia
10. A quién llamar primero
11. El Niño en un millón de hogares
12. Cierre

Se avanza con las flechas del teclado, Re Pág / Av Pág, Inicio o los botones Anterior / Siguiente. Un selector cambia el hogar y toda la historia se recalcula.

## Cómo funciona por dentro

### Flujo de los datos

```
datos del reto (CSV, en una carpeta local)
   │
   ├─► notebook/generar.py ─► notebook (ETL, modelo de mora, ICE, arquetipos, El Niño, portafolio)
   │                              └─► notebook/salidas/modelo_app.json   (riesgo, ICE, arquetipo, portafolio, El Niño)
   │
   └─► scripts/build-data.mjs ─► public/data/hogares.json   (un objeto por hogar, listo para la app)
                                     │
                                     └─► la app (React) lo lee al abrir; nivel.html lo lleva adentro
```

`scripts/build-data.mjs` (`npm run datos`) lee los CSV del reto y calcula todo lo que la app necesita por hogar. Si existe la salida del notebook, toma de ahí el riesgo de mora, el ICE, el arquetipo y el portafolio para que la app y el notebook digan lo mismo. Si no existe, usa reglas provisionales equivalentes y la app lo advierte.

La app no hace cálculos pesados: lee un solo archivo JSON y todo lo demás se calcula en el navegador al vuelo.

### La hora pico

Se define de **6:00 p. m. a 9:59 p. m.** (horas 18, 19, 20 y 21). Es la franja que más exige al sistema y la que el reto pide aliviar.

### Consumo permanente y lo que se puede apagar

El **consumo permanente** de un hogar es el percentil 10 de sus horas con consumo: lo que nunca baja (nevera, router, equipos en espera). En la pantalla Hoy, lo que se puede apagar a una hora es el consumo típico del hogar a esa hora menos su permanente. El ahorro en pesos usa el precio del kWh de las facturas del propio hogar.

### Equivalencias

- **Litros de agua**: 1 kWh equivale a unos **680 litros** que pasan por una central hidroeléctrica con 600 m de caída y 90 % de eficiencia (1000 · 9,81 · 600 · 0,9 J por m³, unos 1,47 kWh por m³).
- **Horas de nevera y router de una vecina**: kWh ahorrados entre el consumo permanente mediano de los hogares del reto.
- **Horas pico de un hogar del reto**: kWh ahorrados entre el consumo mediano de una hora pico.

### El embalse de Chigüi

El nivel del agua combina el ICE del hogar con cuánto bajó su consumo de punta en las últimas cuatro semanas frente a las cuatro anteriores. Siempre queda entre 12 % y 95 %. Al mover la hora, el embalse sube hasta 30 puntos más en la hora en que el hogar más puede apagar, en proporción a lo que podría apagar. Con el embalse por debajo de 25 %, o justo cuando el agua baja, Chigüi se pone triste.

### El ICE

Cuatro subíndices de 0 a 100 (100 es mejor). Cada uno es el **percentil** del hogar entre los hogares del reto, para que sean comparables entre sí:

| Subíndice | Qué mide | Peso |
|---|---|---|
| Hora pico | qué tan poco de su consumo cae de 6 a 10 p. m. | 30 % |
| Consumo (eficiencia) | kWh por día frente a los demás hogares | 25 % |
| Pagos | 100 menos el riesgo de mora del modelo | 25 % |
| Regularidad (estabilidad) | qué tan parejo es su consumo diario (coeficiente de variación) | 20 % |

**Por qué esos pesos**: la punta pesa más porque es la que alivia el sistema ante El Niño, el foco del reto. Pago y consumo son los dos objetivos de negocio. La regularidad sirve sobre todo para planear. El notebook prueba que el orden de los hogares no depende de esta elección fina: mueve los pesos miles de veces y compara con pesos iguales.

**Segmentos**:
- **Eficiente**: ICE de 65 o más.
- **Mejorable**: de 45 a 64.
- **Prioritario**: menos de 45.

### Riesgo de pago

Es la probabilidad de que la **próxima factura** se pague tarde o no se pague, en escala de 0 a 100, según el modelo supervisado del notebook (ver [El notebook](#el-notebook)). Si el notebook no se ha corrido, se usa una regla provisional que la app marca como tal:
- 40 % del peso: proporción de facturas pagadas tarde;
- 20 %: proporción de facturas pendientes;
- 30 %: la mora más larga (hasta 180 días);
- 10 %: la irregularidad del consumo.

### Arquetipos de consumo

Los hogares se agrupan por la **forma** de su día, no por cuánto gastan. El perfil de 24 horas se normaliza para que sume 1, y se agrupa con k-medias. Los grupos se nombran según dónde concentran el consumo: **nocturno**, **diurno**, **matutino** o **parejo**. El notebook prueba de 2 a 6 grupos y reporta la silueta de cada opción.

### Señales de uso (desagregación ligera)

Sin medidores por aparato, la curva hora a hora se separa en cuatro señales:

| Señal | Cómo se calcula | En la casa de la app |
|---|---|---|
| Permanente | consumo permanente las 24 horas | Cocina (nevera) |
| Noche | lo que sube de 6 a 11 p. m. por encima del permanente | Sala |
| Cargas fuertes cortas | horas muy por encima de lo normal para esa hora (ducha eléctrica, horno, plancha) | Baño |
| Resto | lo que las otras tres no explican | Alcobas y uso de día |
| Entregado a la red | inyección de los paneles, si los hay | Techo solar |

La ficha de EPM muestra el **balance**: qué parte del consumo medido explican las señales. Si sumaran más que lo medido, el modelo estaría mal y la ficha lo advierte.

### Portafolio por hogar

Cada hogar recibe **hasta 3 productos** del portafolio de EPM del reto. Cada producto tiene una regla de negocio explícita que da un puntaje de 0 a 100. Entra si llega a 35, y se ordenan de mayor a menor:

| Producto | Qué lo activa | Puntaje |
|---|---|---|
| Energía prepago (`PREPAGO`) | riesgo de mora de 40 o más, o 2 facturas pendientes o más | riesgo + 5 por factura pendiente (máximo 4) |
| Eficiencia energética (`EFICIENCIA`) | consumo diario alto frente a los demás; consumo permanente alto | % de hogares que gastan menos + 15 si el permanente pasa de 100 W |
| Solar (`SOLAR`) | más de 1,2 kWh de 9 a. m. a 4 p. m., sin paneles y riesgo menor que 50 | consumo diurno frente a 2,5 kWh, menos la mitad del riesgo |
| Solar + Baterías (`SOLAR_BATERIAS`) | ya tiene paneles; o mucha punta, buen pago y consumo alto | 75 si tiene paneles; si no, según su % en punta y su riesgo |
| Solar comunitaria (`SOLAR_COMUNITARIA`) | mucho consumo en punta; suma si no puede instalar paneles | 0,8 × (100 − subíndice de punta) + 20 si no puede instalar |
| EPM a tu puerta (`EPM_A_TU_PUERTA`) | energía reactiva alta o consumo muy irregular | % de reactiva + 25 si es irregular |

El sistema solar sugerido se dimensiona con el consumo de día y **4 horas de sol pico**. La eficiencia supone que el diagnóstico baja el consumo un 15 %. El notebook prueba qué tan estable es el portafolio cuando se mueven sus propias constantes.

### kW movibles y "a quién llamar primero"

Cada hogar puede mover, por supuesto, el **30 %** de su consumo de punta a otra hora. Ese consumo, repartido en las cuatro horas pico, es su potencia movible en kW. Ordenar los hogares por esa potencia y acumularla da la curva de "a quién llamar primero".

### Simulador de El Niño

Por hogar:
- **kW fuera de punta**: consumo de punta por hora × parte que mueve.
- **kWh al año**: consumo × ahorro por ver su consumo × 365. A eso se suma que el 30 % de los hogares con permanente alto cambia la nevera (35 % menos de consumo permanente).
- **En riesgo**: si su riesgo de mora es 50 o más.
- **Cartera expuesta**: su factura promedio × el alza.

La muestra se extrapola a los clientes elegidos (y, para potencia y energía, solo a los que adoptan). El intervalo del 90 % sale de **remuestrear los hogares 2.000 veces** (bootstrap) con una semilla fija, para que no cambie entre visitas. Como en los datos una factura más cara no se asocia con más mora, el alza no cambia cuántos clientes están en riesgo: cambia cuánta plata queda expuesta. La app no inventa una cifra de clientes nuevos en mora.

Escenario base, el mismo del notebook:

| Supuesto | Valor |
|---|---|
| Clientes residenciales | 1.000.000 |
| Adopción | 15 % |
| Punta que se mueve | 30 % |
| Ahorro por ver el consumo | 2 % |
| Alza de tarifa | 20 % |

### Piloto A/B

El tamaño de muestra por grupo sale de una prueba t de dos grupos: n = 2 · (z₀,₉₇₅ + z₀,₈)² · σ² / δ². Aquí σ es la desviación del consumo de punta entre los hogares reales, y δ es el efecto mínimo elegido sobre la punta media.

### Voz de Chigüi

- **Escuchar**: reconocimiento de voz del navegador (Web Speech API, `es-CO`). Muestra en vivo lo que va entendiendo.
- **Hablar**: [Supertonic 2](https://huggingface.co/onnx-community/Supertonic-TTS-2-ONNX), un modelo de voz abierto (licencia OpenRAIL), corre dentro del navegador con Transformers.js en un *web worker*.
  - La primera vez se bajan el motor (jsDelivr) y el modelo (Hugging Face, unos 260 MB) y quedan en caché.
  - La respuesta se lee frase por frase: mientras suena una, se prepara la siguiente.
  - Las cifras y siglas se dicen como las diría una persona.
  - **El texto que lee Chigüi nunca sale del computador.**
  - Si el modelo no carga, se usa una voz del sistema en español. Solo se aceptan voces locales, porque una voz en línea enviaría las cifras del hogar a un servidor.

## El notebook

**El notebook ya ejecutado, con sus tablas y gráficas, está en [`notebook/nivel_ice_mora.ipynb`](notebook/nivel_ice_mora.ipynb).** GitHub lo muestra directamente, sin instalar nada.

`notebook/generar.py` arma el notebook `nivel_ice_mora.ipynb` y escribe sus salidas en `notebook/salidas/`. Todas las cifras se calculan ahí; el texto no lleva números escritos a mano. Secciones:

1. **Carga y calidad de los datos**: duplicados, negativos, ceros y horas faltantes. Las horas faltantes no se rellenan, y los días con menos de 22 horas medidas no entran a las cifras diarias. Las facturas, los pagos y la mora se enlazan por hogar y fecha de vencimiento, porque `facturas.csv` no trae número de factura.
2. **Variable objetivo**: una factura es morosa si se pagó después del vencimiento, o si sigue sin pagar y ya venció a la fecha de corte. Las canceladas se excluyen; las pendientes que aún no vencen quedan sin etiqueta, porque son las que hay que puntuar.
3. **Variables por hogar** a partir del consumo.
4. **Modelo de riesgo de mora**: unidad = una factura. Cada variable usa solo lo que EPM sabía el día de emisión:
   - historia de pago;
   - la factura actual;
   - el consumo de los 30 días anteriores;
   - el perfil del hogar.

   Se comparan regresión logística (varios conjuntos de variables y regularizaciones) y *gradient boosting*, y se reportan todos. Uno de los conjuntos usa **solo consumo y factura**, para responder si el consumo hora a hora predice la mora por sí mismo. Validación:
   - **por hogar** (GroupKFold): el modelo nunca ve facturas del hogar que predice;
   - **en el tiempo**: entrena con el 70 % más antiguo y prueba con el 30 % más reciente.

   Intervalos por bootstrap de hogares y comparación contra una línea base sin modelo.
5. **Scoring**: probabilidad de mora de la factura más reciente de cada hogar, y una revisión de si el modelo sirve para simular un alza de tarifa.
6. **ICE**: subíndices, pesos y por qué esos pesos. Revisa la redundancia entre subíndices, mueve los pesos miles de veces (Dirichlet) y compara el orden con Spearman.
7. **Arquetipos**: k-medias sobre el perfil normalizado, de 2 a 6 grupos, con silueta.
8. **Impacto ante El Niño**: MW en punta, GWh y clientes y cartera en riesgo, con intervalos del 90 %.
9. **Portafolio por hogar**: reglas, matriz de puntajes y análisis de sensibilidad (2.000 simulaciones moviendo cada puntaje ±20 % y el umbral entre 30 y 40).
10. **Salidas y limitaciones**: escribe `modelo_app.json` (lo que lee la app) y `portafolio_hogares.csv`.

## Qué es real, estimado, simulado o propuesta

Cada cifra de la app lleva una etiqueta pequeña que dice de dónde sale:

| Etiqueta | Significa | Ejemplos |
|---|---|---|
| **Real** | sale tal cual de los datos del reto | facturas, consumo de punta por barrio, ICE de cada hogar |
| **Estimado** | se calcula con un modelo o un supuesto declarado | litros de agua, próxima factura, reparto por cuartos, riesgo de pago, El Niño |
| **Simulado** | no existe en los datos y se inventó para la demo | barrios y posición en el mapa |
| **Propuesta** | algo que Nivel propone hacer, aún no existe | descuento en punta, premio del barrio, mensaje de WhatsApp, tablet en la casa |

## Privacidad

- Los archivos CSV del reto no están en este repositorio: `public/data/`, `nivel.html` y `notebook/salidas/` están en `.gitignore`. El notebook ejecutado sí está, con sus resultados por hogar, y la versión web usa los datos del reto.
- La búsqueda en lenguaje natural del panel funciona con reglas locales.
- La voz de Chigüi corre en el navegador. Solo se descarga el modelo; nunca se envía texto.
- El reconocimiento de voz es el del navegador. En Chrome, el audio se procesa en los servidores del proveedor del navegador; si eso no es aceptable, se puede escribir en vez de hablar.

## Cómo correrlo

Requisitos: Node.js 20.19 o más (o 22.12 o más) y, para el notebook, Python 3.10 o más.

1. Instalar dependencias y generar los datos de la app a partir de la carpeta local con los CSV del reto (`consumos.csv`, `facturas.csv`, `fecha_pago.csv`, `dias_mora.csv`, `cuentas.csv`):

   ```bash
   npm install
   npm run datos -- ~/ruta/a/datos-reto   # escribe public/data/hogares.json (por defecto lee ~/Downloads/datos-reto)
   ```

2. Abrir la app:

   ```bash
   npm run dev                            # http://localhost:5180
   ```

   Si falta el archivo de datos, la app lo dice y explica cómo generarlo.

3. Opcional: generar y ejecutar el notebook, y volver a armar los datos para que la app use el modelo de mora, el ICE, los arquetipos, el portafolio y El Niño del notebook:

   ```bash
   python3 -m venv .venv && .venv/bin/pip install pandas numpy scikit-learn matplotlib nbformat nbclient jupyter
   .venv/bin/python notebook/generar.py
   cd notebook && ../.venv/bin/jupyter nbconvert --to notebook --execute --inplace nivel_ice_mora.ipynb
   cd .. && npm run datos
   ```

4. Opcional: un solo archivo, sin servidor.

   ```bash
   npm run html
   ```

   Arma `nivel.html`, que abre con doble clic. Lleva la app y los datos adentro, así que **es solo para uso local**: no se sube ni se publica.

Otros comandos:

| Comando | Para qué |
|---|---|
| `npm run build` | Revisa tipos y arma la app en `dist/` |
| `npm run lint` | Revisa el código con oxlint |
| `npm run preview` | Sirve la versión armada |

## Estructura del proyecto

```
├── scripts/build-data.mjs     CSV del reto → public/data/hogares.json (ICE, señales, portafolio, barrios)
├── notebook/generar.py        arma el notebook del análisis y sus salidas
├── notebook/nivel_ice_mora.ipynb  el notebook ya ejecutado, con resultados
├── src/
│   ├── main.tsx               rutas de la app
│   ├── data.ts                tipos, carga de datos, formatos (pesos, horas, fechas) y equivalencias
│   ├── components/
│   │   ├── Chigui.tsx         Chigüi en SVG: ánimos y embalse animado
│   │   ├── CasaMapa.tsx       la casa en corte y el reparto por cuartos
│   │   ├── charts.tsx         curva de 24 horas, barras, mapa de calor, medidores
│   │   └── Estado.tsx         cargando, error, vacío y etiquetas de origen
│   ├── lib/
│   │   ├── consulta.ts        búsqueda en lenguaje natural → filtros
│   │   ├── nino.ts            simulador de El Niño, curva de costo y tamaño de muestra
│   │   ├── mensaje.ts         mensaje de WhatsApp por hogar
│   │   ├── voz.ts             escuchar y hablar
│   │   └── voz.worker.ts      la voz de Chigüi en un web worker
│   ├── pages/
│   │   ├── Portal.tsx, Demo.tsx, Tablet.tsx
│   │   ├── hogar/             Hoy, Casa, Factura, Barrio, Beneficios, Asistente (Chigüi) y cálculos
│   │   └── epm/               Hogares, Ficha, Mapa, Niño, Piloto
│   └── styles/                tokens de diseño, base y estilos de la app
└── vite.config.ts             build normal y build de un solo archivo (nivel.html)
```

## Limitaciones

- **22 hogares.** Toda extrapolación a un millón de clientes supone que la muestra se parece a la población; por eso cada cifra extrapolada lleva su intervalo.
- **La historia de pago predice casi todo.** El modelo de mora empata con la línea base (la tasa de atraso que el hogar ya traía), y el consumo hora a hora aporta poco por sí solo. El consumo sirve sobre todo para el ICE y para El Niño.
- **Eficiencia sin tamaño del hogar.** El reto no trae número de personas ni área: un hogar grande puede verse "ineficiente" sin serlo.
- **Señales de uso inferidas.** Los cuartos de la casa salen de la forma de la curva, no de medidores por aparato.
- **El efecto de un alza de tarifa no se puede estimar** con estos datos: no hubo alzas reales. Por eso se reporta la cartera expuesta en pesos y no un número de clientes nuevos en mora.
- **Barrios simulados**: el reto no trae dirección.
- **Portafolio sin validar contra compras reales.** Las reglas son explícitas y estables, pero su efecto se debe medir en el piloto.
- **Prototipo.** Los botones de "Ver planes de pago" y "Quiero que EPM me visite" no envían nada. Los mensajes de WhatsApp, el descuento y el premio del barrio son propuestas.

## Uso de inteligencia artificial

Declarado según las reglas del reto:

- **Código**: el código de la app y del notebook se escribió con ayuda de Claude (Anthropic), un asistente de IA que trabajó en mi computador. Para escribirlo, Claude leyó partes de los datos (encabezados, muestras y resultados del notebook). Los archivos CSV del reto no se subieron a este repositorio.
- **Voz de Chigüi**: es Supertonic 2, un modelo de voz abierto que corre en el navegador.
- **Video del pitch**: se editó con ayuda de Claude y HyperFrames.

## Tecnología

- **App**: Vite, React 19, TypeScript y React Router. Gráficas en SVG propio, sin librerías de gráficas.
- **Fuentes**: Fredoka (títulos) y Figtree (texto), por ser libres y cercanas a la identidad de EPM. No se usa ni se redibuja el logo de EPM.
- **Voz**: Web Speech API para escuchar; Supertonic 2 con Transformers.js para hablar.
- **Notebook**: Python con pandas, NumPy, scikit-learn y matplotlib.
