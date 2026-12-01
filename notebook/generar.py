"""Genera el cuaderno nivel_ice_mora.ipynb. Correr con: .venv/bin/python notebook/generar.py"""
from pathlib import Path
import nbformat as nbf

celdas = []
md = lambda t: celdas.append(nbf.v4.new_markdown_cell(t.strip()))
py = lambda t: celdas.append(nbf.v4.new_code_cell(t.strip()))

md("""
# Nivel: Índice de Comportamiento Energético (ICE) y riesgo de mora

Hackatón Innóvate Grupo EPM 2026. Este cuaderno va de los datos crudos del reto a las cifras que usa la app **Nivel**:

1. Carga y calidad de los datos
2. ETL: consumo hora a hora y facturas
3. Variables por hogar
4. Modelo supervisado de riesgo de mora, validado por hogar y en el tiempo
5. Scoring de la próxima factura de cada hogar
6. ICE: subíndices, pesos y por qué esos pesos
7. Arquetipos de consumo
8. Impacto ante El Niño: MW en punta, GWh y clientes en riesgo, con intervalos
9. Portafolio de productos por hogar
10. Salidas y limitaciones

**Reglas que respeta:** los datos se leen de una carpeta local y no salen del computador. Todas las cifras se calculan aquí; no hay números escritos a mano en el texto. Este cuaderno se escribió con ayuda de IA (Claude), declarado según las reglas del reto.
""")

py("""
import ast, json, warnings
from pathlib import Path
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from sklearn.cluster import KMeans
from sklearn.metrics import roc_auc_score, brier_score_loss, log_loss, silhouette_score
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.model_selection import GroupKFold
from sklearn.inspection import permutation_importance
from sklearn.calibration import calibration_curve
warnings.filterwarnings('ignore', category=FutureWarning)
warnings.filterwarnings('ignore', message='.*encountered in matmul')   # aviso falso de la librería matemática de macOS con numpy 2

DATOS = Path.home() / 'Downloads' / 'datos-reto'      # cambie esta ruta si los datos están en otra carpeta
SALIDAS = Path('salidas'); SALIDAS.mkdir(exist_ok=True)
SEMILLA = 42
rng = np.random.default_rng(SEMILLA)
PUNTA = [18, 19, 20, 21]                               # 6:00 p. m. a 9:59 p. m.

# Colores de marca EPM
VERDE, MENTA, LIMA, NARANJA, NOCHE, CIELO, ROJO = '#007934', '#e9f4eb', '#7ad400', '#ff7900', '#2a4461', '#46a6e9', '#d80c0c'
plt.rcParams.update({'figure.figsize': (9, 3.8), 'axes.spines.top': False, 'axes.spines.right': False,
                     'axes.prop_cycle': plt.cycler(color=[VERDE, NARANJA, CIELO, NOCHE, LIMA, ROJO]), 'font.size': 10})
pd.set_option('display.float_format', lambda x: f'{x:,.3f}')
pd.set_option('display.width', 140)
""")

md("## 1. Carga y calidad de los datos")
py("""
cons = pd.read_csv(DATOS / 'consumos.csv', parse_dates=['date'])
fact = pd.read_csv(DATOS / 'facturas.csv', parse_dates=['date', 'date_expiration', 'date_payment'])
fpago = pd.read_csv(DATOS / 'fecha_pago.csv')
mora = pd.read_csv(DATOS / 'dias_mora.csv', parse_dates=['due_date'])
cuentas = pd.read_csv(DATOS / 'cuentas.csv')
for n, df in [('consumos', cons), ('facturas', fact), ('fecha_pago', fpago), ('dias_mora', mora), ('cuentas', cuentas)]:
    print(f'{n:<11} {df.shape[0]:>8,} filas {df.shape[1]:>3} columnas')
cons.head(3)
""")

md("""
### Consumo hora a hora
Revisamos duplicados, valores negativos, ceros y horas faltantes por hogar. Una hora faltante no se rellena: los promedios se calculan con las horas medidas y los días con menos de 22 horas no entran a las cifras diarias.
""")
py("""
dup = int(cons.duplicated(['id_service', 'date']).sum())
neg = (cons[['cons', 'injec']] < 0).sum().to_dict()
print('Duplicados (hogar, hora):', dup, '| negativos:', neg, '| nulos en cons:', int(cons.cons.isna().sum()))
cons = cons.drop_duplicates(['id_service', 'date']).sort_values(['id_service', 'date']).reset_index(drop=True)

calidad = cons.groupby('id_service').agg(desde=('date', 'min'), hasta=('date', 'max'), horas=('date', 'size'),
                                         ceros_pct=('cons', lambda s: 100 * (s == 0).mean()),
                                         max_kwh_hora=('cons', 'max'))
calidad['esperadas'] = ((calidad.hasta - calidad.desde).dt.total_seconds() / 3600 + 1).astype(int)
calidad['faltantes_pct'] = 100 * (1 - calidad.horas / calidad.esperadas)
calidad.round(2)
""")

py("""
cons['hora'] = cons.date.dt.hour
cons['dia'] = cons.date.dt.normalize()
cons['cons_punta'] = cons.cons.where(cons.hora.isin(PUNTA), 0.0)
dias = cons.groupby(['id_service', 'dia']).agg(kwh=('cons', 'sum'), kwh_punta=('cons_punta', 'sum'), n=('cons', 'size')).reset_index()
diasc = dias[dias.n >= 22]
print(f'Días medidos: {len(dias):,}; días completos (22 horas o más): {len(diasc):,} ({100 * len(diasc) / len(dias):.1f} %)')
""")

md("""
### Facturas, pagos y mora
`facturas.csv` no trae el número de factura. Los registros de `dias_mora.csv` se enlazan con `fecha_pago.csv` (factura → hogar) y luego con la factura por **hogar y fecha de vencimiento**. La fecha de corte del reto se deduce de `dias_mora`: vencimiento + días de mora.
""")
py("""
def conceptos(txt):
    o = dict(kwh=0.0, precio=np.nan, subsidio=0.0, intereses=0.0, reactiva=0.0, excedentes=0.0)
    for c in ast.literal_eval(txt):
        n, t = c['concept'], c['total']
        if n == 'Energía activa': o['kwh'] += c['quantity']; o['precio'] = c['unit_value']
        elif n == 'Ajuste energía activa': o['kwh'] += c['quantity']
        elif n.startswith('Subsidio') or n == 'Ajuste subsidios': o['subsidio'] += t
        elif 'mora' in n.lower(): o['intereses'] += t
        elif 'reactiva' in n.lower(): o['reactiva'] += t
        elif 'xcedentes' in n: o['excedentes'] += t
    return pd.Series(o)

fx = pd.concat([fact.drop(columns=['concepts', 'platform_payments']), fact.concepts.apply(conceptos)], axis=1)
mora = mora.merge(fpago, on='id_bill', how='left')
CORTE = (mora.due_date + pd.to_timedelta(mora.days, unit='D'))
print('Fechas de corte deducidas:', sorted(CORTE.dt.date.unique()))
CORTE = CORTE.mode()[0]

claves = mora.drop_duplicates(['id_service', 'due_date'])
print('Registros de mora:', len(mora), '| enlazables por hogar y vencimiento:', len(claves))
fx = fx.merge(claves.rename(columns={'due_date': 'date_expiration', 'days': 'dias_mora'})[['id_service', 'date_expiration', 'dias_mora']],
              on=['id_service', 'date_expiration'], how='left')
print('Mora enlazada a facturas:', int(fx.dias_mora.notna().sum()), '| estados de esas facturas:', fx[fx.dias_mora.notna()].state.value_counts().to_dict())
fx.state.value_counts()
""")

md("""
## 2. Variable objetivo
Una factura es **morosa** (`y = 1`) si se pagó después de su vencimiento, o si sigue sin pagar y ya venció a la fecha de corte. Es **al día** (`y = 0`) si se pagó a tiempo. Las facturas canceladas se excluyen, y las pendientes que aún no vencen quedan sin etiqueta: son justo las que el modelo debe puntuar.
""")
py("""
fx = fx[fx.state != 'Cancelada'].sort_values(['id_service', 'date']).reset_index(drop=True)
fx['dias_tarde'] = (fx.date_payment - fx.date_expiration).dt.days
vencida = fx.date_expiration < CORTE
fx['y'] = np.select([fx.date_payment.notna() & (fx.dias_tarde > 0), fx.date_payment.notna(), fx.date_payment.isna() & vencida], [1, 0, 1], default=-1)
print(fx.y.map({1: 'morosa', 0: 'al día', -1: 'sin vencer (a puntuar)'}).value_counts().to_string())
et = fx[fx.y >= 0]
print(f"\\nTasa de mora en facturas etiquetadas: {et.y.mean():.1%}")

fig, ax = plt.subplots(1, 2, figsize=(10, 3.4))
fx.dias_tarde.dropna().clip(-15, 60).plot.hist(bins=40, ax=ax[0], color=VERDE)
ax[0].axvline(0, color=ROJO, lw=1); ax[0].set_title('Días entre vencimiento y pago (recortado a 60)'); ax[0].set_xlabel('días')
et.groupby('id_service').y.mean().sort_values().plot.bar(ax=ax[1], color=NARANJA)
ax[1].set_title('Tasa de mora por hogar'); ax[1].set_xlabel('')
plt.tight_layout(); plt.show()
""")

md("## 3. Variables por hogar (consumo)")
py("""
g = cons.groupby('id_service')
perfil = cons.pivot_table(index='id_service', columns='hora', values='cons', aggfunc='mean')
base = g.cons.apply(lambda s: s[s > 0].quantile(0.10))                   # consumo permanente por hora
umbral = np.maximum(base + 0.25, g.cons.quantile(0.97))                  # carga fuerte: 3 % de horas más altas del hogar
pico = cons.cons > cons.id_service.map(umbral)
gd = diasc.groupby('id_service')

H = pd.DataFrame({
    'kwh_dia': gd.kwh.mean(),
    'cv_diario': gd.kwh.std() / gd.kwh.mean(),
    'base_kwh': base,
    'punta_kwh_dia': perfil[PUNTA].sum(axis=1),
    'punta_share': perfil[PUNTA].sum(axis=1) / perfil.sum(axis=1),
    'picos_dia': pico.groupby(cons.id_service).sum() / gd.size(),
    'solar_kwh': g.injec.sum(),
    'dias_medidos': gd.size(),
})
H['solar'] = H.solar_kwh > 10
H = H.join(cuentas.set_index('id_service')[['account_category']])
H.round(3)
""")

py("""
fig, ax = plt.subplots(figsize=(9, 3.4))
prom = perfil.mean()
ax.axvspan(17.5, 21.5, color=NARANJA, alpha=0.12, label='punta 6 a 10 p. m.')
for _, fila in perfil.iterrows(): ax.plot(fila.index, fila.values, color=VERDE, alpha=0.12, lw=1)
ax.plot(prom.index, prom.values, color=VERDE, lw=3, label='promedio de los 22 hogares')
ax.set_xticks(range(0, 24, 3)); ax.set_xlabel('hora'); ax.set_ylabel('kWh por hora'); ax.legend(frameon=False)
ax.set_title('Día típico: cada línea es un hogar'); plt.tight_layout(); plt.show()
print(f'La punta concentra en promedio el {H.punta_share.mean():.1%} del consumo en el {len(PUNTA) / 24:.1%} de las horas.')
""")

md("""
## 4. Modelo supervisado de riesgo de mora

**Unidad:** una factura. **Pregunta:** el día que EPM emite la factura, ¿qué probabilidad hay de que se pague tarde o no se pague?

Abajo están las variables candidatas; más adelante se elige qué conjunto usar.

Para que el modelo sea honesto, cada variable usa **solo lo que EPM sabía el día de emisión**:

| Grupo | Variables |
|---|---|
| Historia de pago | facturas anteriores ya resueltas, tasa de atraso suavizada, si la última se pagó tarde, días de atraso promedio, facturas vencidas y abiertas al emitir |
| Factura actual | valor (log), valor frente a la mediana previa del hogar, cambio de kWh, % de subsidio, cobro de intereses de mora, reactiva, excedentes solares |
| Consumo hora a hora, 30 días antes | kWh por día, % en punta, cobertura de medición |
| Perfil del hogar | % en punta, variabilidad diaria, consumo permanente, cargas fuertes |
""")
py("""
def historia(gr):
    filas = []
    for _, r in gr.iterrows():
        prev = gr[gr.date < r.date]
        conocidas = prev[prev.date_payment.notna() & (prev.date_payment <= r.date)]     # pagos que EPM ya veía
        n = len(conocidas); tarde = int((conocidas.dias_tarde > 0).sum())
        abiertas = prev[(prev.date_expiration < r.date) & (prev.date_payment.isna() | (prev.date_payment > r.date))]
        filas.append(dict(
            hist_n=n,
            ultima_tarde=float(conocidas.dias_tarde.iloc[-1] > 0) if n else np.nan,
            hist_tasa_tarde=(tarde + 1) / (n + 2),                    # suavizado: sin historia vale 0,5
            hist_dias_tarde=conocidas.dias_tarde.clip(lower=0).mean() if n else np.nan,
            abiertas_al_emitir=len(abiertas),
            valor_rel=r.payment_value / prev.payment_value.median() if len(prev) else np.nan,
            kwh_cambio=r.kwh / prev.kwh.iloc[-1] if len(prev) and prev.kwh.iloc[-1] > 0 else np.nan,
        ))
    return pd.DataFrame(filas, index=gr.index)

fx = fx.join(pd.concat([historia(gr) for _, gr in fx.groupby('id_service')]))

def consumo_previo(r, dias_ventana=30):
    d = diasc[(diasc.id_service == r.id_service) & (diasc.dia < r.date) & (diasc.dia >= r.date - pd.Timedelta(days=dias_ventana))]
    if d.empty: return pd.Series(dict(kwh_dia_30d=np.nan, punta_30d=np.nan, cobertura_30d=0.0))
    return pd.Series(dict(kwh_dia_30d=d.kwh.mean(), punta_30d=d.kwh_punta.sum() / max(d.kwh.sum(), 1e-9), cobertura_30d=len(d) / dias_ventana))

fx = fx.join(fx.apply(consumo_previo, axis=1))
bruto = fx.payment_value - fx.subsidio
fx['log_valor'] = np.log1p(fx.payment_value.clip(lower=0))
fx['subsidio_pct'] = (-fx.subsidio / bruto.where(bruto > 0)).fillna(0)
fx['cobra_intereses'] = (fx.intereses > 0).astype(int)
fx['reactiva_pct'] = (fx.reactiva / fx.payment_value.where(fx.payment_value > 0)).fillna(0)
fx['excedentes_solares'] = (fx.excedentes != 0).astype(int)
# valores extremos: se recortan y se pasan a logaritmo para que un solo mes raro no domine el modelo
fx['valor_rel_log'] = np.log(fx.valor_rel.clip(0.2, 5))
fx['kwh_cambio_log'] = np.log(fx.kwh_cambio.clip(0.2, 5))
fx['reactiva_pct'] = fx.reactiva_pct.clip(0, 1)
fx['subsidio_pct'] = fx.subsidio_pct.clip(0, 1)
fx = fx.join(H[['punta_share', 'cv_diario', 'base_kwh', 'picos_dia']], on='id_service')

CONJUNTOS = {
    'Todas': ['hist_n', 'hist_tasa_tarde', 'hist_dias_tarde', 'abiertas_al_emitir', 'ultima_tarde', 'log_valor', 'valor_rel_log', 'kwh_cambio_log',
              'subsidio_pct', 'cobra_intereses', 'reactiva_pct', 'excedentes_solares', 'kwh_dia_30d', 'punta_30d', 'cobertura_30d',
              'punta_share', 'cv_diario', 'base_kwh', 'picos_dia'],
    'Compacta': ['hist_tasa_tarde', 'ultima_tarde', 'abiertas_al_emitir', 'cobra_intereses', 'hist_n', 'log_valor', 'valor_rel_log', 'kwh_dia_30d', 'punta_30d'],
    'Solo consumo y factura': ['kwh_dia_30d', 'punta_30d', 'kwh_cambio_log', 'log_valor', 'punta_share', 'cv_diario', 'base_kwh', 'picos_dia'],
}
et = fx[fx.y >= 0].reset_index(drop=True)
print(f'{len(et)} facturas etiquetadas de {et.id_service.nunique()} hogares')
et[CONJUNTOS['Todas']].describe().T[['count', 'mean', 'min', 'max']]
""")

md("""
### Qué variables usar
Con 300 facturas, muchas variables pueden empeorar el modelo. Comparamos tres conjuntos con dos niveles de regularización y **reportamos todos**. El conjunto «Solo consumo y factura» responde una pregunta del reto: ¿el consumo hora a hora predice la mora sin mirar la historia de pagos?
""")
py("""
def logistica(C):
    return make_pipeline(SimpleImputer(strategy='median', add_indicator=True), StandardScaler(), LogisticRegression(C=C, max_iter=5000))

def validar(m, cols):
    # AUC por hogar (GroupKFold) y en el tiempo (70 % antiguo para entrenar, 30 % reciente para probar)
    yy, gg = et.y.values, et.id_service.values
    p = np.zeros(len(yy))
    for trn, tst in GroupKFold(n_splits=5).split(et, yy, gg):
        p[tst] = m.fit(et.loc[trn, cols], yy[trn]).predict_proba(et.loc[tst, cols])[:, 1]
    viejo = (et.date < et.date.quantile(0.70)).values
    pt = m.fit(et.loc[viejo, cols], yy[viejo]).predict_proba(et.loc[~viejo, cols])[:, 1]
    return roc_auc_score(yy, p), roc_auc_score(yy[~viejo], pt)

filas = []
for nombre, cols in CONJUNTOS.items():
    for C in (0.05, 0.3):
        a_h, a_t = validar(logistica(C), cols)
        filas.append({'variables': nombre, 'C': C, 'n': len(cols), 'AUC por hogar': a_h, 'AUC en el tiempo': a_t})
seleccion = pd.DataFrame(filas)
seleccion['promedio'] = seleccion[['AUC por hogar', 'AUC en el tiempo']].mean(axis=1)
viejo = (et.date < et.date.quantile(0.70)).values
print(f"Línea base (atraso histórico): AUC por hogar {roc_auc_score(et.y, et.hist_tasa_tarde):.3f}, en el tiempo {roc_auc_score(et.y[~viejo], et.hist_tasa_tarde[~viejo]):.3f}")
mejor = seleccion.loc[seleccion.promedio.idxmax()]
VARIABLES, C_ELEGIDO = CONJUNTOS[mejor.variables], float(mejor.C)
print(f"Elegido: «{mejor.variables}» con C = {C_ELEGIDO}. Se eligió con las mismas validaciones: su ventaja sobre la línea base se lee como empate técnico, no como mejora probada.")
seleccion.round(3)
""")

md("""
### Validación
Con 22 hogares, el riesgo real es que el modelo **memorice hogares**. Por eso validamos de dos formas:

- **Por hogar (GroupKFold, 5 grupos):** el modelo nunca ve facturas del hogar que predice. Mide si sirve para clientes nuevos.
- **En el tiempo:** se entrena con el 70 % más antiguo de las facturas y se prueba con el 30 % más reciente. Mide si sirve hacia adelante.

Los intervalos son del 90 % y salen de un bootstrap **por hogar** (se remuestrean hogares, no facturas), porque las facturas de un mismo hogar no son independientes. Comparamos contra una **línea base** sin modelo: la tasa de atraso que el hogar ya traía.
""")
py("""
def modelos():
    return {
        'Línea base: atraso histórico': None,
        'Regresión logística': logistica(C_ELEGIDO),
        'Gradient boosting': HistGradientBoostingClassifier(max_depth=3, learning_rate=0.05, max_iter=150, l2_regularization=1.0, min_samples_leaf=15, random_state=SEMILLA),
    }

def metricas(y, p, grupos, B=1000):
    hs = np.unique(grupos); idx = {h: np.where(grupos == h)[0] for h in hs}
    r = np.random.default_rng(SEMILLA); aucs, briers = [], []
    for _ in range(B):
        ii = np.concatenate([idx[h] for h in r.choice(hs, len(hs), replace=True)])
        if len(np.unique(y[ii])) < 2: continue
        aucs.append(roc_auc_score(y[ii], p[ii])); briers.append(brier_score_loss(y[ii], p[ii]))
    return {'AUC': roc_auc_score(y, p), 'AUC 5 %': np.percentile(aucs, 5), 'AUC 95 %': np.percentile(aucs, 95),
            'Brier': brier_score_loss(y, p), 'Brier 5 %': np.percentile(briers, 5), 'Brier 95 %': np.percentile(briers, 95),
            'Log loss': log_loss(y, np.clip(p, 1e-4, 1 - 1e-4))}

X, y, grupos = et[VARIABLES], et.y.values, et.id_service.values
oof = {}
for nombre, m in modelos().items():
    p = np.zeros(len(y))
    for trn, tst in GroupKFold(n_splits=5).split(X, y, grupos):
        if m is None: p[tst] = X.iloc[tst].hist_tasa_tarde.values
        else: m.fit(X.iloc[trn], y[trn]); p[tst] = m.predict_proba(X.iloc[tst])[:, 1]
    oof[nombre] = p
oof['Sin información: tasa global'] = np.full(len(y), y.mean())
res_hogar = pd.DataFrame({k: metricas(y, v, grupos) for k, v in oof.items() if k != 'Sin información: tasa global'}).T
print('Validación por hogar (el modelo no ve al hogar que predice)')
print(f"Brier de referencia sin información (predecir siempre {y.mean():.2f}): {brier_score_loss(y, oof['Sin información: tasa global']):.3f}")
res_hogar.round(3)
""")

py("""
corte_t = et.date.quantile(0.70)
tr_t, te_t = et[et.date < corte_t], et[et.date >= corte_t]
res_t = {}
for nombre, m in modelos().items():
    if m is None: p = te_t.hist_tasa_tarde.values
    else: m.fit(tr_t[VARIABLES], tr_t.y.values); p = m.predict_proba(te_t[VARIABLES])[:, 1]
    res_t[nombre] = metricas(te_t.y.values, p, te_t.id_service.values)
res_tiempo = pd.DataFrame(res_t).T
print(f'Validación en el tiempo: entrena con facturas antes del {corte_t.date()} ({len(tr_t)}), prueba con {len(te_t)} posteriores')
res_tiempo.round(3)
""")

py("""
# Elegimos la regresión logística salvo que el boosting le gane con claridad en ambas validaciones: es más fácil de explicar a un cliente y a un regulador.
gana_gb = all(r.loc['Gradient boosting', 'AUC'] > r.loc['Regresión logística', 'AUC'] + 0.03 for r in (res_hogar, res_tiempo))
ELEGIDO = 'Gradient boosting' if gana_gb else 'Regresión logística'
print('Modelo elegido:', ELEGIDO)

fig, ax = plt.subplots(1, 2, figsize=(10, 3.6))
frac, media = calibration_curve(y, oof[ELEGIDO], n_bins=6, strategy='quantile')
ax[0].plot([0, 1], [0, 1], color='#999', lw=1, ls='--'); ax[0].plot(media, frac, 'o-', color=VERDE)
ax[0].set_title('Calibración (validación por hogar)'); ax[0].set_xlabel('probabilidad predicha'); ax[0].set_ylabel('mora observada')
orden =np.argsort(-oof[ELEGIDO]); capt = np.cumsum(y[orden]) / y.sum()
orden_b = np.argsort(-oof['Línea base: atraso histórico']); capt_b = np.cumsum(y[orden_b]) / y.sum()
xs = np.arange(1, len(y) + 1) / len(y)
ax[1].plot(xs, capt, color=VERDE, lw=2, label=ELEGIDO); ax[1].plot(xs, capt_b, color=NARANJA, lw=2, label='línea base')
ax[1].plot([0, 1], [0, 1], color='#999', lw=1, ls='--', label='al azar')
ax[1].set_title('Ganancia: % de facturas morosas encontradas'); ax[1].set_xlabel('% de facturas revisadas, de mayor a menor riesgo'); ax[1].legend(frameon=False)
plt.tight_layout(); plt.show()
k20 = int(0.2 * len(y))
print(f'Revisando el 20 % de facturas con más riesgo se encuentra el {capt[k20 - 1]:.0%} de las morosas (línea base: {capt_b[k20 - 1]:.0%}; al azar: 20 %).')
""")

md("### Qué mira el modelo")
py("""
final = modelos()[ELEGIDO].fit(X, y)
imp = permutation_importance(final, X, y, scoring='roc_auc', n_repeats=30, random_state=SEMILLA)
importancia = pd.Series(imp.importances_mean, index=VARIABLES).sort_values()
fig, ax = plt.subplots(figsize=(8, 4.6))
importancia.plot.barh(ax=ax, color=[VERDE if v > 0 else '#bbb' for v in importancia])
ax.set_title('Importancia por permutación (caída de AUC al desordenar la variable)'); plt.tight_layout(); plt.show()
if ELEGIDO == 'Regresión logística':
    lr = final[-1]; nombres = list(VARIABLES) + [f'falta_{VARIABLES[i]}' for i in final[0].indicator_.features_]
    coef = pd.Series(lr.coef_[0], index=nombres).sort_values()
    print('Coeficientes estandarizados (positivo = más riesgo):'); print(coef.round(3).to_string())
""")

md("""
## 5. Scoring: riesgo de la próxima factura
Para cada hogar se toma su factura más reciente y se calcula la probabilidad de mora con el modelo entrenado en todas las facturas etiquetadas.

**¿Sirve el modelo para simular un alza de tarifa?** Solo si en los datos las facturas más caras de lo habitual se asocian con más mora. Lo revisamos abajo con el coeficiente del valor de la factura.
""")
py("""
ult = fx.sort_values('date').groupby('id_service').tail(1).set_index('id_service')
p_hoy = final.predict_proba(ult[VARIABLES])[:, 1]
score = pd.DataFrame({'factura': ult.date.dt.date, 'estado': ult.state, 'p_mora': p_hoy}, index=ult.index)
if ELEGIDO == 'Regresión logística':
    coef_valor = coef.reindex(['log_valor', 'valor_rel_log']).dropna()
    print('Coeficientes del valor de la factura (positivo = una factura más cara sube el riesgo):', coef_valor.round(3).to_dict())
    if (coef_valor <= 0).all():
        print('En estos datos una factura más cara NO se asocia con más mora: el modelo no puede estimar el efecto de un alza.')
        print('Por eso el alza se trata abajo como cartera en riesgo (pesos), no como clientes nuevos en mora.')
score['riesgo_modelo'] = np.floor(100 * score.p_mora).astype(int)   # truncado: riesgo ≥ 50 equivale a p ≥ 50 %

app = Path('../public/data/hogares.json')
if app.exists():
    hogares_app = pd.DataFrame(json.loads(app.read_text())['hogares']).set_index('id')
    # la app guarda su regla provisional en riesgoRegla (riesgo ya trae el del modelo una vez sincronizada)
    score['riesgo_app'] = hogares_app.pago.apply(lambda p: p.get('riesgoRegla', p['riesgo']))
    rho = score[['riesgo_modelo', 'riesgo_app']].corr(method='spearman').iloc[0, 1]
    print(f'Correlación de Spearman entre el riesgo del modelo y la regla provisional de la app: {rho:.2f}')
score.sort_values('p_mora', ascending=False).round(3)
""")

md("""
## 6. ICE: índice de comportamiento energético
Cuatro subíndices de 0 a 100 (100 es mejor), cada uno como **percentil** entre los 22 hogares para que sean comparables:

| Subíndice | Qué mide | Peso |
|---|---|---|
| Punta | qué tan poco de su consumo cae de 6 a 10 p. m. | 30 % |
| Eficiencia | kWh por día frente a los demás | 25 % |
| Pago | 100 menos el riesgo del modelo de mora | 25 % |
| Estabilidad | qué tan parejo es su consumo diario | 20 % |

**Por qué esos pesos.** La punta pesa más porque es la que alivia el sistema ante El Niño, que es el foco del reto. Pago y eficiencia son los dos objetivos de negocio. La estabilidad pesa menos porque es sobre todo un apoyo para planear. Abajo se prueba que el orden de los hogares **no depende de esta elección fina**: se revisa redundancia entre subíndices y se mueven los pesos miles de veces.
""")
py("""
def percentil(s, menor_es_mejor=True):
    p = (s.rank(method='average') - 1) / (len(s) - 1)
    return 100 * (1 - p) if menor_es_mejor else 100 * p

S = pd.DataFrame({'punta': percentil(H.punta_share), 'eficiencia': percentil(H.kwh_dia),
                  'pago': 100 - score.riesgo_modelo.reindex(H.index), 'estabilidad': percentil(H.cv_diario)})
PESOS = pd.Series({'punta': 0.30, 'eficiencia': 0.25, 'pago': 0.25, 'estabilidad': 0.20})
H['ice'] = (S * PESOS).sum(axis=1).round().astype(int)
H['segmento'] = pd.cut(H.ice, [-1, 44.5, 64.5, 101], labels=['Prioritario', 'Mejorable', 'Eficiente'])
print('Correlación de Spearman entre subíndices (cerca de 0 = miden cosas distintas):')
S.corr(method='spearman').round(2)
""")

py("""
def ice_con(w): return (S.values * w).sum(axis=1)
base_ice = ice_con(PESOS.values)
def estabilidad(alpha, n=5000):
    W = rng.dirichlet(alpha, size=n)
    I = S.values @ W.T                                     # hogares x simulaciones
    rhos = [pd.Series(I[:, j]).corr(pd.Series(base_ice), method='spearman') for j in range(n)]
    seg = np.digitize(I, [44.5, 64.5])
    mismo = (seg == np.digitize(base_ice, [44.5, 64.5])[:, None]).mean(axis=1)
    return np.array(rhos), I, mismo

rho_cerca, I_cerca, mismo_cerca = estabilidad(PESOS.values * 50)          # pesos que varían unos ±5 puntos
rho_azar, _, mismo_azar = estabilidad(np.ones(4))                        # pesos completamente al azar
iguales = ice_con(np.full(4, 0.25))
pca_w = np.abs(np.linalg.svd((S - S.mean()).values / S.std().values, full_matrices=False)[2][0]); pca_w /= pca_w.sum()
print(f'Pesos cercanos (±5 puntos): Spearman mediano con el ICE base {np.median(rho_cerca):.3f}, 5 % peor {np.percentile(rho_cerca, 5):.3f}; '
      f'cada hogar queda en su mismo segmento el {mismo_cerca.mean():.0%} de las veces')
print(f'Pesos al azar: Spearman mediano {np.median(rho_azar):.3f}, 5 % peor {np.percentile(rho_azar, 5):.3f}')
print(f"Pesos iguales (25 % cada uno): Spearman {pd.Series(iguales).corr(pd.Series(base_ice), method='spearman'):.3f}")
print('Pesos de la primera componente principal:', dict(zip(S.columns, pca_w.round(2))),
      f"| Spearman {pd.Series(ice_con(pca_w)).corr(pd.Series(base_ice), method='spearman'):.3f}")

orden = np.argsort(base_ice)
fig, ax = plt.subplots(figsize=(10, 3.8))
lo, hi = np.percentile(I_cerca, 5, axis=1), np.percentile(I_cerca, 95, axis=1)
ax.vlines(range(len(orden)), lo[orden], hi[orden], color=VERDE, alpha=0.35, lw=6, label='90 % con pesos ±5 puntos')
ax.plot(range(len(orden)), base_ice[orden], 'o', color=VERDE, label='ICE con los pesos elegidos')
for u in (44.5, 64.5): ax.axhline(u, color='#bbb', lw=1, ls='--')
ax.set_xticks(range(len(orden))); ax.set_xticklabels(H.index[orden], rotation=90); ax.set_ylabel('ICE'); ax.legend(frameon=False)
ax.set_title('El ICE de cada hogar y cuánto se mueve si cambian los pesos'); plt.tight_layout(); plt.show()
""")

py("""
H.join(S.round(0).add_prefix('sub_'))[['ice', 'segmento', 'sub_punta', 'sub_eficiencia', 'sub_pago', 'sub_estabilidad', 'kwh_dia', 'punta_share']].sort_values('ice', ascending=False)
""")

md("""
## 7. Arquetipos de consumo
Agrupamos los hogares por la **forma** de su día (perfil horario normalizado para que sume 1), no por cuánto gastan. Probamos de 2 a 6 grupos y reportamos la silueta de cada uno.
""")
py("""
Xp = perfil.div(perfil.sum(axis=1), axis=0).values
sil = {k: silhouette_score(Xp, KMeans(k, n_init=20, random_state=SEMILLA).fit_predict(Xp)) for k in range(2, 7)}
print('Silueta por número de grupos:', {k: round(v, 3) for k, v in sil.items()})
K = 4                                                   # el que usa la app; ver nota abajo si otro k tiene mejor silueta
km = KMeans(K, n_init=20, random_state=SEMILLA).fit(Xp)
H['grupo'] = km.labels_
C = pd.DataFrame(km.cluster_centers_, columns=perfil.columns)
def nombre(c):
    if c[PUNTA].sum() >= C[PUNTA].sum(axis=1).max() - 1e-9: return 'Consumo nocturno'
    if c[list(range(10, 15))].sum() >= C[list(range(10, 15))].sum(axis=1).max() - 1e-9: return 'Consumo diurno'
    if c[list(range(5, 9))].sum() >= C[list(range(5, 9))].sum(axis=1).max() - 1e-9: return 'Consumo matutino'
    return 'Consumo parejo'
nombres = {i: nombre(C.loc[i]) for i in C.index}
H['arquetipo'] = H.grupo.map(nombres)
fig, ax = plt.subplots(figsize=(9, 3.6))
for i in C.index: ax.plot(C.columns, C.loc[i] * 100, lw=2.5, label=f'{nombres[i]} ({(km.labels_ == i).sum()} hogares)')
ax.axvspan(17.5, 21.5, color=NARANJA, alpha=0.1); ax.set_ylabel('% del consumo del día'); ax.set_xlabel('hora'); ax.legend(frameon=False)
ax.set_title('Forma del día de cada perfil de consumo'); plt.tight_layout(); plt.show()
print(f'Mejor silueta: k = {max(sil, key=sil.get)}. Con k = {K} la silueta es {sil[K]:.3f}.')
""")

md("""
## 8. Impacto ante El Niño
Escenario base, el mismo de la app: 1.000.000 de clientes residenciales, **15 %** adopta Nivel, cada hogar que adopta mueve el **30 %** de su consumo de punta a otra hora y ahorra el **2 %** de su energía por ver su consumo, y el 30 % de los hogares con consumo permanente alto cambia la nevera (35 % menos de consumo permanente); la tarifa sube **20 %**.

- **MW fuera de la punta:** potencia promedio desplazada de 6 a 10 p. m.
- **GWh al año:** energía ahorrada por los hogares que adoptan.
- **Clientes en alto riesgo:** clientes cuya próxima factura tiene 50 % o más de probabilidad de mora según el modelo.
- **Cartera en riesgo por el alza:** cuánto más facturarían al mes esos clientes si la tarifa sube 20 %. El modelo no puede decir cuántos clientes *nuevos* caerían en mora (ver sección 5), así que no se inventa esa cifra.

Los 22 hogares son una muestra pequeña, así que los intervalos del 90 % salen de remuestrear hogares 2.000 veces.
""")
py("""
ESC = dict(clientes=1_000_000, adopcion=0.15, movible=0.30, reduccion=0.02, alza=0.20)
kw_mov = H.punta_kwh_dia / len(PUNTA) * ESC['movible']
# ahorro por ver el consumo + nevera eficiente en el 30 % de los hogares con consumo permanente alto (oferta del portafolio)
kwh_ano = H.kwh_dia * 365 * ESC['reduccion'] + np.where(H.base_kwh > 0.1, H.base_kwh * 0.35 * 24 * 365 * 0.3, 0)
p_base = score.p_mora.reindex(H.index)
alto = (p_base >= 0.5).astype(float)
factura_media = fx[fx.payment_value > 0].sort_values('date').groupby('id_service').payment_value.apply(lambda s: s.tail(6).mean()).reindex(H.index)
extra_mes = alto * factura_media * ESC['alza']                       # pesos adicionales al mes que deberían pagar los de alto riesgo

def nino(ix):
    return dict(MW=kw_mov.values[ix].mean() * ESC['clientes'] * ESC['adopcion'] / 1000,
                GWh=kwh_ano.values[ix].mean() * ESC['clientes'] * ESC['adopcion'] / 1e6,
                alto_riesgo=alto.values[ix].mean() * ESC['clientes'],
                cartera_mes=extra_mes.values[ix].mean() * ESC['clientes'] / 1e6)
todos = np.arange(len(H))
puntual = nino(todos)
boot = pd.DataFrame([nino(rng.integers(0, len(H), len(H))) for _ in range(2000)])
tabla_nino = pd.DataFrame({'estimado': puntual, 'p5': boot.quantile(0.05), 'p95': boot.quantile(0.95)})
etiquetas = {'MW': 'MW fuera de la punta', 'GWh': 'GWh ahorrados al año', 'alto_riesgo': 'clientes en alto riesgo de mora (p ≥ 50 %)', 'cartera_mes': 'millones de pesos al mes que el alza suma a la factura de esos clientes'}
tabla_nino.index = tabla_nino.index.map(etiquetas)
tabla_nino.style.format('{:,.1f}')
""")

py("""
adop = np.linspace(0.05, 0.6, 12)
mw = [kw_mov.mean() * ESC['clientes'] * a / 1000 for a in adop]
fig, ax = plt.subplots(figsize=(8, 3.4))
lo = [boot.MW.quantile(0.05) / ESC['adopcion'] * a for a in adop]; hi = [boot.MW.quantile(0.95) / ESC['adopcion'] * a for a in adop]
ax.fill_between(adop * 100, lo, hi, color=VERDE, alpha=0.2, label='intervalo del 90 %'); ax.plot(adop * 100, mw, color=VERDE, lw=2.5, label='estimado')
ax.axvline(ESC['adopcion'] * 100, color=NARANJA, ls='--', lw=1, label='escenario base')
ax.set_xlabel('% de clientes que adoptan'); ax.set_ylabel('MW fuera de la punta'); ax.legend(frameon=False)
ax.set_title('Potencia que sale de la hora pico según la adopción'); plt.tight_layout(); plt.show()

orden_kw = kw_mov.sort_values(ascending=False); acum = orden_kw.cumsum() / orden_kw.sum()
print(f'La mitad de la potencia movible está en {int((acum < 0.5).sum()) + 1} de los {len(H)} hogares: '
      + ', '.join(orden_kw.index[: int((acum < 0.5).sum()) + 1]))
""")

md("""
## 9. Portafolio de productos por hogar

El reto entrega seis productos de EPM (`portafolio.csv`). Para cada hogar recomendamos **hasta 3, ordenados por prioridad**, y cada uno se justifica con señales de sus propios datos.

**Cómo se decide.** Cada producto tiene una regla de negocio que da un **puntaje de 0 a 100** a partir de señales medibles. Un producto entra si su puntaje llega a **35**, y se ordenan de mayor a menor.

| Código | Señales que lo activan | Puntaje |
|---|---|---|
| `PREPAGO` | riesgo de mora alto (≥ 40) o 2 facturas pendientes o más | riesgo del modelo + 5 por factura pendiente (máximo 4) |
| `EFICIENCIA` | consumo diario alto frente a los demás; consumo permanente alto | % de hogares que gastan menos + 15 si el permanente pasa de 100 W |
| `SOLAR` | consumo de 9 a. m. a 4 p. m. mayor a 1,2 kWh, sin paneles, riesgo de mora menor a 50 | consumo diurno frente a 2,5 kWh, menos la mitad del riesgo |
| `SOLAR_BATERIAS` | ya tiene paneles y entrega energía a la red; o mucha punta, buen pago y consumo alto | 75 si tiene paneles; si no, según su % en punta y su riesgo |
| `SOLAR_COMUNITARIA` | mucho consumo en la hora pico; suma si no puede instalar paneles | 0,8 × (100 − subíndice de punta) + 20 si no puede instalar |
| `EPM_A_TU_PUERTA` | energía reactiva alta (motores o equipos desajustados) o consumo muy irregular | % de reactiva + 25 si es irregular |

**Lo que esto no es.** No hay datos de qué productos compraron los hogares, así que estas reglas **no se pueden validar contra un resultado**. Son reglas de negocio explícitas y auditables; abajo se prueba qué tan sensibles son a sus propias constantes, y el piloto A/B de la app es la forma de medir si funcionan.
""")
py("""
CATALOGO = {   # tal como lo entrega el reto (portafolio.csv)
    'EFICIENCIA': ('Eficiencia energética (diagnóstico energético profundo)', 'Visita técnica que identifica dónde se pierde energía en el hogar y qué cambiar para consumir menos.'),
    'SOLAR': ('Solar', 'Paneles en el techo para que el hogar genere su propia energía.'),
    'SOLAR_COMUNITARIA': ('Solar comunitaria (VPP)', 'Participar en una planta solar virtual o en programas de respuesta de la demanda, sin instalar nada en casa.'),
    'SOLAR_BATERIAS': ('Solar + Baterías', 'Paneles con almacenamiento para usar la energía generada en otros momentos del día.'),
    'EPM_A_TU_PUERTA': ('EPM a tu puerta', 'Servicios técnicos para el hogar: instalación, reparación y mantenimiento de electro y gasodomésticos; reparación de redes internas de agua, gas y energía; y asistencias contra imprevistos 24/7 por suscripción.'),
    'PREPAGO': ('Energía prepago', 'Pagar la energía por adelantado y controlar el gasto.'),
}
HSP, UMBRAL = 4, 35                      # horas de sol pico supuestas; puntaje mínimo para recomendar
redondo = lambda x: int(np.floor(x + 0.5))                         # redondeo comercial (0,5 sube), igual que la app
r2 = lambda x: np.floor(x * 100 + 0.5) / 100
coma = lambda x: f'{r2(x):.2f}'.rstrip('0').rstrip('.').replace('.', ',')
def pct_app(v, q):                                                 # percentil sin interpolar, igual que la app
    v = np.sort(np.asarray(v)); return v[min(len(v) - 1, int(np.floor(q * len(v))))]

# Señales por hogar, calculadas igual que en la app para que ambas muestren las mismas cifras
pagos = fact.assign(tarde=(fact.date_payment - fact.date_expiration).dt.days > 0, pendiente=fact.state == 'Pendiente')
precios = pd.concat([fact.id_service, fact.concepts.apply(conceptos).precio], axis=1)
sen = pd.DataFrame(index=H.index)
for i, c in cons.groupby('id_service'):
    pos = c.cons[c.cons > 0]
    b = pct_app(pos, 0.10)
    dd = diasc[diasc.id_service == i].kwh
    sen.loc[i, 'base'] = np.floor(b * 1000 + 0.5) / 1000
    sen.loc[i, 'cv'] = dd.std(ddof=0) / dd.mean()
    sen.loc[i, 'picos_dia'] = (c.cons > max(b + 0.25, pct_app(c.cons, 0.97))).sum() / len(dd)
    sen.loc[i, 'reactiva'] = c.reactive_in.fillna(0).sum() / c.cons.sum()
    sen.loc[i, 'dias'] = c.dia.nunique()
sen['kwh_dia'] = H.kwh_dia
sen['punta_dia'] = H.punta_kwh_dia
sen['punta_share'] = H.punta_share
sen['diurno'] = perfil[list(range(9, 16))].sum(axis=1)
sen['solar'] = H.solar
sen['solar_kwh'] = H.solar_kwh
sen['precio'] = precios[precios.precio > 0].groupby('id_service').precio.mean().round()
sen['riesgo'] = score.riesgo_modelo.reindex(H.index)
sen['tarde'] = pagos.groupby('id_service').tarde.sum()
sen['pendientes'] = pagos.groupby('id_service').pendiente.sum()
sen['mora_max'] = mora.groupby('id_service').days.max().reindex(H.index).fillna(0)
sen['sub_punta'] = S.punta.round()
sen['sub_eficiencia'] = S.eficiencia.round()
sen = sen.fillna({'tarde': 0, 'pendientes': 0})
sen[['kwh_dia', 'base', 'punta_share', 'diurno', 'reactiva', 'cv', 'picos_dia', 'solar', 'riesgo', 'tarde', 'pendientes', 'mora_max']].round(3)
""")
py("""
def candidatos(x, k=None):
    # Todos los productos con su puntaje (sin filtrar). k escala el puntaje de cada producto (para la sensibilidad).
    k = k or {}
    out = []
    def add(cod, puntaje, senales, **extra):
        p = redondo(max(0, min(100, puntaje * k.get(cod, 1))))
        out.append(dict(codigo=cod, nombre=CATALOGO[cod][0], que=CATALOGO[cod][1], puntaje=p, senales=senales, **extra))
    movible = x.punta_dia * 0.3
    mas_que = redondo(100 - x.sub_eficiencia)
    mora = x.riesgo >= 40 or x.pendientes >= 2
    if mora:
        add('PREPAGO', x.riesgo + 5 * min(4, x.pendientes), [
            f'Riesgo de mora de {x.riesgo:.0f} de 100',
            f"{x.tarde:.0f} {'pago tardío' if x.tarde == 1 else 'pagos tardíos'} y {x.pendientes:.0f} {'factura pendiente' if x.pendientes == 1 else 'facturas pendientes'}",
            *([f'Mora de hasta {x.mora_max:.0f} días'] if x.mora_max else [])],
            kwhMes=0, pesosMes=0, nota='Controlar el gasto antes de que crezca la deuda; no ofrecerle créditos nuevos')
    ahorro = x.kwh_dia * 0.15 * 30
    add('EFICIENCIA', mas_que + (15 if x.base > 0.1 else 0), [
        f'Gasta {coma(x.kwh_dia)} kWh al día, más que el {mas_que} % de los hogares',
        f'{redondo(x.base * 1000)} W encendidos todo el día (nevera, equipos en espera)'],
        kwhMes=r2(ahorro), pesosMes=redondo(ahorro * x.precio), nota='Supuesto: el diagnóstico baja 15 % el consumo')
    if not x.solar and x.diurno > 1.2 and x.riesgo < 50:
        kwp = r2(x.diurno / HSP)
        add('SOLAR', min(100, x.diurno / 2.5 * 100) - x.riesgo / 2, [
            f'{coma(x.diurno)} kWh al día entre 9 a. m. y 4 p. m., cuando hay sol',
            f'Riesgo de mora de {x.riesgo:.0f} de 100: puede financiar los paneles'],
            kwhMes=r2(x.diurno * 30), pesosMes=redondo(x.diurno * 30 * x.precio), kwp=kwp, nota=f'Sistema de {coma(kwp)} kWp, con {HSP} horas de sol pico supuestas')
    if x.solar:
        add('SOLAR_BATERIAS', 75, [
            f'Entregó {redondo(x.solar_kwh)} kWh a la red en el periodo medido',
            f'{redondo(x.punta_share * 100)} % de su energía cae de 6 a 10 p. m.: la batería guarda el sol para la noche'],
            kwhMes=r2(x.solar_kwh / (x.dias / 30)), pesosMes=0, nota='Revisar primero su mora: ofrecer solo con plan de pago' if mora else 'Usa en la noche lo que hoy regala a la red')
    elif x.punta_share >= 0.23 and x.riesgo < 30 and x.kwh_dia >= 4:
        add('SOLAR_BATERIAS', (x.punta_share - 0.15) * 400 + (30 - x.riesgo), [
            f'{redondo(x.punta_share * 100)} % de su energía cae de 6 a 10 p. m.',
            f'Gasta {coma(x.kwh_dia)} kWh al día y tiene riesgo de mora de {x.riesgo:.0f} de 100'],
            kwhMes=0, pesosMes=0, nota='Paneles de día y batería para la hora pico')
    no_instala = x.riesgo >= 40 or x.diurno <= 1.2
    add('SOLAR_COMUNITARIA', (100 - x.sub_punta) * 0.8 + (20 if no_instala else 0), [
        f'{redondo(x.punta_share * 100)} % de su energía cae en la hora pico, de 6 a 10 p. m.',
        f'Podría mover {coma(movible / len(PUNTA))} kW fuera de la punta con avisos de Nivel',
        *(['No necesita techo ni crédito: no instala nada en casa'] if no_instala else [])],
        kwhMes=r2(movible * 30), pesosMes=redondo(movible * 30 * x.precio * 0.15), nota='Mover 30 % de la punta; descuento propuesto de 15 % sobre lo movido')
    irregular = x.cv >= 0.3
    if x.reactiva >= 0.3 or irregular:
        add('EPM_A_TU_PUERTA', x.reactiva * 100 + (25 if irregular else 0), [
            *([f'Energía reactiva igual al {redondo(x.reactiva * 100)} % de la activa: posible motor o electrodoméstico desajustado'] if x.reactiva >= 0.3 else []),
            *([f'Consumo muy irregular de un día a otro (variación de {redondo(x.cv * 100)} %)'] if irregular else []),
            *(['Cargas fuertes y cortas a diario: posible ducha eléctrica, revisar la instalación'] if x.picos_dia > 0.5 else [])],
            kwhMes=0, pesosMes=0, nota='Revisión técnica por suscripción')
    return out

def recomendar(x, k=None, umbral=UMBRAL):
    c = sorted([p for p in candidatos(x, k) if p['puntaje'] >= umbral], key=lambda p: -p['puntaje'])[:3]   # orden estable ante empates
    return [dict(p, prioridad=j + 1) for j, p in enumerate(c)]

PORTAFOLIO = {i: recomendar(sen.loc[i]) for i in H.index}
portafolio = pd.DataFrame([dict(hogar=i, prioridad=p['prioridad'], codigo=p['codigo'], puntaje=p['puntaje'], justificacion='; '.join(p['senales']),
                                kwh_mes=p['kwhMes'], pesos_mes=p['pesosMes']) for i, ps in PORTAFOLIO.items() for p in ps])
portafolio.set_index(['hogar', 'prioridad'])
""")
py("""
# Puntaje de cada producto en cada hogar (en blanco: la regla no aplica; en gris: no llega a 35)
M = pd.DataFrame({i: {p['codigo']: p['puntaje'] for p in candidatos(sen.loc[i])} for i in H.index}).T.reindex(columns=list(CATALOGO))
fig, ax = plt.subplots(figsize=(10, 3.6))
im = ax.imshow(M.T.where(M.T >= UMBRAL), aspect='auto', cmap='Greens', vmin=0, vmax=100)
ax.imshow(np.where(M.T.values < UMBRAL, 1.0, np.nan), aspect='auto', cmap='Greys', vmin=0, vmax=4)
for (j, i), v in np.ndenumerate(M.T.values):
    if not np.isnan(v): ax.text(i, j, f'{v:.0f}', ha='center', va='center', fontsize=7, color='white' if v >= 70 else '#333')
ax.set_xticks(range(len(M))); ax.set_xticklabels(M.index, rotation=90); ax.set_yticks(range(len(M.columns))); ax.set_yticklabels(M.columns)
ax.set_title('Puntaje de cada producto por hogar (gris: menos de 35; se recomiendan los 3 mayores)'); plt.colorbar(im, ax=ax, fraction=0.02); plt.tight_layout(); plt.show()
print('Hogares a los que se les recomienda cada producto:', portafolio.codigo.value_counts().to_dict())
print('Productos por hogar:', portafolio.groupby('hogar').size().value_counts().sort_index().to_dict())
""")
md("""
### Qué tan sensible es el portafolio a sus propias constantes
Las constantes de las reglas (cuánto suma cada señal, el umbral de 35) son decisiones de negocio. Para ver si el resultado depende de ellas, se simula 2.000 veces: el puntaje de **cada producto** se multiplica por un factor al azar entre 0,8 y 1,2 y el umbral se mueve entre 30 y 40. Se mide cuántas veces cada hogar conserva su **primer producto** y su **conjunto** de recomendados.
""")
py("""
CODIGOS = list(CATALOGO)
base_set = {i: [p['codigo'] for p in ps] for i, ps in PORTAFOLIO.items()}
igual_1, jacc = [], []
for _ in range(2000):
    k = dict(zip(CODIGOS, rng.uniform(0.8, 1.2, len(CODIGOS)))); u = rng.uniform(30, 40)
    for i in H.index:
        s_ = [p['codigo'] for p in recomendar(sen.loc[i], k, u)]; b_ = base_set[i]
        igual_1.append((i, (s_[:1] == b_[:1])))
        jacc.append((i, len(set(s_) & set(b_)) / max(1, len(set(s_) | set(b_)))))
igual_1 = pd.DataFrame(igual_1, columns=['hogar', 'igual']).groupby('hogar').igual.mean()
jacc = pd.DataFrame(jacc, columns=['hogar', 'j']).groupby('hogar').j.mean()
sens = pd.DataFrame({'primer producto': [base_set[i][0] if base_set[i] else '' for i in H.index], 'mismo primer producto': igual_1, 'coincidencia del conjunto (Jaccard)': jacc}, index=H.index)
print(f'Con constantes ±20 % y umbral entre 30 y 40, el primer producto se mantiene el {igual_1.mean():.0%} de las veces '
      f'y el conjunto coincide en promedio un {jacc.mean():.0%} (Jaccard).')
print('Hogares cuyo primer producto cambia en más del 30 % de las simulaciones:', ', '.join(igual_1[igual_1 < 0.7].index) or 'ninguno')
sens.round(2)
""")

md("## 10. Salidas")
py("""
ficha = H.join(S.round(0).add_prefix('sub_')).join(score[['p_mora', 'riesgo_modelo']])
ficha['kw_punta_movible'] = kw_mov
cols = ['account_category', 'ice', 'segmento', 'sub_punta', 'sub_eficiencia', 'sub_pago', 'sub_estabilidad', 'arquetipo',
        'riesgo_modelo', 'p_mora', 'kwh_dia', 'punta_share', 'cv_diario', 'base_kwh', 'picos_dia', 'solar', 'kw_punta_movible']
ficha[cols].sort_values('ice', ascending=False).to_csv(SALIDAS / 'ice_por_hogar.csv', float_format='%.4f')
et.assign(p_validacion_por_hogar=oof[ELEGIDO])[['id_service', 'date', 'date_expiration', 'state', 'payment_value', 'y', 'p_validacion_por_hogar'] + VARIABLES] \\
  .to_csv(SALIDAS / 'scoring_facturas.csv', index=False, float_format='%.4f')
tabla_nino.to_csv(SALIDAS / 'el_nino.csv', float_format='%.2f')
portafolio.to_csv(SALIDAS / 'portafolio_hogares.csv', index=False, encoding='utf-8-sig')
pd.concat({'por hogar': res_hogar, 'en el tiempo': res_tiempo}).to_csv(SALIDAS / 'validacion_modelo.csv', float_format='%.4f')
# para la app: scripts/build-data.mjs lee este archivo (local, ignorado por git) y reemplaza su regla provisional
rb_ = res_hogar.loc['Línea base: atraso histórico']; rm_ = res_hogar.loc[ELEGIDO]
app_json = {
    'modelo': {'nombre': ELEGIDO, 'variables': mejor.variables, 'C': C_ELEGIDO, 'facturas': int(len(et)),
               'auc': round(rm_['AUC'], 3), 'aucLo': round(rm_['AUC 5 %'], 3), 'aucHi': round(rm_['AUC 95 %'], 3),
               'aucBase': round(rb_['AUC'], 3), 'aucTiempo': round(res_tiempo.loc[ELEGIDO, 'AUC'], 3),
               'aucTiempoBase': round(res_tiempo.loc['Línea base: atraso histórico', 'AUC'], 3)},
    'hogares': {i: {'riesgo': int(score.riesgo_modelo[i]), 'pMora': round(float(score.p_mora[i]), 4), 'ice': int(H.ice[i]),
                    'segmento': str(H.segmento[i]), 'arquetipo': str(H.arquetipo[i]), 'sub': {k: int(round(S.loc[i, k])) for k in S.columns}} for i in H.index},
    'nino': {k: {'v': round(float(puntual[k]), 3), 'lo': round(float(boot[k].quantile(0.05)), 3), 'hi': round(float(boot[k].quantile(0.95)), 3)}
             for k in ['MW', 'GWh', 'alto_riesgo', 'cartera_mes']},
    'portafolio': {i: [{k: (float(v) if isinstance(v, (np.floating, float)) else int(v) if isinstance(v, (np.integer,)) else v) for k, v in p.items()} for p in ps]
                   for i, ps in PORTAFOLIO.items()},
}
(SALIDAS / 'modelo_app.json').write_text(json.dumps(app_json, ensure_ascii=False, indent=1))
print('Escrito en', SALIDAS.resolve()); print(*sorted(p.name for p in SALIDAS.glob('*.*')), sep='\\n')
""")

py("""
r = res_hogar.loc[ELEGIDO]; rb = res_hogar.loc['Línea base: atraso histórico']
print('RESUMEN')
print(f'  Datos: {len(cons):,} horas de {cons.id_service.nunique()} hogares; {len(et)} facturas etiquetadas, {et.y.mean():.0%} morosas.')
print(f"  Variables del modelo: «{mejor.variables}», C = {C_ELEGIDO}")
print(f"  Modelo de mora ({ELEGIDO}): AUC por hogar {r['AUC']:.2f} [{r['AUC 5 %']:.2f}, {r['AUC 95 %']:.2f}] frente a {rb['AUC']:.2f} de la línea base;"
      f" en el tiempo {res_tiempo.loc[ELEGIDO, 'AUC']:.2f}.")
print(f'  Portafolio: {len(portafolio)} recomendaciones en {portafolio.hogar.nunique()} hogares; el primer producto se mantiene el {igual_1.mean():.0%} de las veces con constantes ±20 %.')
print(f"  ICE: {H.segmento.value_counts().to_dict()}; con pesos ±5 puntos el orden se mantiene (Spearman mediano {np.median(rho_cerca):.2f}).")
t = tabla_nino.iloc[:, :]
print(f"  El Niño, escenario base: {t.iloc[0, 0]:,.1f} MW [{t.iloc[0, 1]:,.1f}, {t.iloc[0, 2]:,.1f}], {t.iloc[1, 0]:,.1f} GWh al año [{t.iloc[1, 1]:,.1f}, {t.iloc[1, 2]:,.1f}],"
      f" {t.iloc[2, 0]:,.0f} clientes en alto riesgo [{t.iloc[2, 1]:,.0f}, {t.iloc[2, 2]:,.0f}] a los que el alza les sumaría {t.iloc[3, 0]:,.0f} millones de pesos al mes [{t.iloc[3, 1]:,.0f}, {t.iloc[3, 2]:,.0f}].")
""")

md("""
## Limitaciones
- **22 hogares.** Toda extrapolación a un millón de clientes supone que la muestra se parece a la población; por eso cada cifra lleva su intervalo. Con más hogares los intervalos se cierran.
- **La historia de pago predice casi todo.** El modelo empata con la línea base (la tasa de atraso que el hogar ya traía); el consumo hora a hora solo aporta poco por sí mismo. Para la cartera, la señal fuerte es cómo ha pagado el cliente; el consumo sirve sobre todo para el ICE y para El Niño.
- **La mora es frecuente en la muestra.** Una parte grande de las facturas se paga tarde, así que el modelo distingue mejor *cuánto* riesgo que *si* hay riesgo.
- **Eficiencia sin tamaño del hogar.** El reto no trae número de personas ni área; un hogar grande puede verse "ineficiente" sin serlo.
- **Señales de uso inferidas.** Cocina, sala, baño y alcobas en la app salen de la forma de la curva, no de medidores por aparato.
- **El efecto de un alza de tarifa no se puede estimar con estos datos**: no hubo alzas reales y las facturas más caras de lo habitual no se asocian con más mora. Por eso se reporta la cartera en riesgo en pesos y no un número de clientes nuevos en mora.
- **Los barrios de la app son simulados**: el reto no trae dirección.
- **El portafolio no está validado contra compras reales.** No hay datos de qué productos adquirieron los hogares; las reglas son explícitas y estables ante cambios de sus constantes, pero su efecto se debe medir en el piloto.
""")

nb = nbf.v4.new_notebook(cells=celdas, metadata={'kernelspec': {'name': 'python3', 'display_name': 'Python 3', 'language': 'python'}, 'language_info': {'name': 'python'}})
salida = Path(__file__).with_name('nivel_ice_mora.ipynb')
nbf.write(nb, salida)
print('Cuaderno generado:', salida)
