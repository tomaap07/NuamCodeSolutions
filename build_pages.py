"""Generador local de páginas HTML estáticas; no es un backend."""
from pathlib import Path
import re

root = Path(__file__).resolve().parent
source = (root / 'site-template.html').read_text(encoding='utf-8')
header = source.split('<main>')[0]
footer = source.split('</main>')[1]
routes = {'inicio':'index.html','mantenedor':'mantenedor.html','carga':'carga-masiva.html','auditoria':'auditoria.html','equipo':'equipo.html','normativa':'normativa.html','contacto':'contacto.html','flujo':'flujo.html'}

def section(anchor):
    return re.search(r'<section\b[^>]*\bid="'+anchor+r'"[^>]*>.*?</section>',source,re.S).group()

def write_page(filename, title, content):
    html = header + '<main>' + content + '</main>' + footer
    for anchor, route in routes.items():
        html = html.replace(f'href="#{anchor}"',f'href="{route}"')
    html = html.replace('Normativas del prototipo ↑','Normativas del prototipo →')
    html = html.replace('<title>NuamCodeSolutions | Mantenedor Tributario</title>',f'<title>{title} | NuamCodeSolutions</title>')
    html = html.replace(f'href="{filename}">',f'href="{filename}" aria-current="page">')
    (root / filename).write_text(html,encoding='utf-8')

titles = {'mantenedor':'Mantenedor tributario','carga':'Carga masiva','auditoria':'Auditoría','equipo':'Nuestro equipo','normativa':'Normativa y reglamentos','flujo':'Flujo de la propuesta'}
for anchor,title in titles.items():
    breadcrumb = f'<div class="breadcrumb"><a href="index.html">Inicio</a> / {title}</div>'
    write_page(routes[anchor],title,breadcrumb+section(anchor))

write_page('contacto.html','Contacto Chile','''
<section class="contact-page"><div class="section-heading"><p class="eyebrow">Contacto · Chile</p><h2>Conectemos con<br><span>las fuentes oficiales.</span></h2><p class="lead">Canales públicos de nuam / Bolsa de Santiago en Chile.</p></div>
<div class="contact-grid">
<article><small>01 · Teléfono</small><h3>Hablemos</h3><p>+56 2 2399 3000</p><p>Información pública de contacto en Chile.</p></article>
<article><small>02 · Correo</small><h3>Atención al cliente</h3><p>sac.cl@nuamx.com</p><p>Canal oficial para consultas sobre productos y servicios.</p></article>
<article><small>03 · Dirección</small><h3>Santiago, Chile</h3><p>La Bolsa 64</p><p>Región Metropolitana, Santiago.</p></article></div>
<div class="contact-notice"><h3>Un prototipo académico, no una plataforma oficial</h3><p>NuamCodeSolutions es una propuesta de INACAP. Aquí no se reciben consultas, documentos ni datos personales. Para contactar a nuam, utiliza sus canales oficiales.</p><a class="button primary" href="https://www.nuamx.com/en/contact-us" target="_blank" rel="noopener">Consultar fuente oficial ↗</a></div></section>''')

quick = re.search(r'<section class="quick-links".*?</section>',source,re.S).group()
promotion = '''
<section class="home-benefits"><div class="section-heading split-heading"><div><p class="eyebrow">Una nueva forma de trabajar</p><h2>Menos complejidad.<br><span>Más claridad.</span></h2></div><p>Descubre una propuesta de experiencia tributaria que pone la información, la revisión y la trazabilidad en el centro. Diseñada para mostrar cómo podría ser un flujo de trabajo más ordenado.</p></div>
<div class="benefit-grid">
<article><span>01</span><h3>Información a la vista</h3><p>Una presentación organizada de los 29 factores tributarios, con ocho decimales y estados visuales fáciles de interpretar.</p><a href="mantenedor.html">Conocer el mantenedor →</a></article>
<article><span>02</span><h3>Revisión antes de avanzar</h3><p>Explora una maqueta de pre-ingesta de certificados y archivos CSV, con indicadores y observaciones de ejemplo.</p><a href="carga-masiva.html">Explorar carga masiva →</a></article>
<article><span>03</span><h3>Una historia trazable</h3><p>Visualiza cómo podrían presentarse las acciones de cada operador en un historial claro para las revisiones internas.</p><a href="auditoria.html">Visitar auditoría →</a></article></div></section>
<section class="home-banner"><div><p class="eyebrow light">Diseño al servicio de la información</p><h2>Una experiencia conectada.<br>Un recorrido más simple.</h2><p>Desde la entrada de documentos hasta la revisión de factores: conoce el flujo conceptual de nuestra propuesta.</p></div><a class="button primary" href="flujo.html">Ver el diagrama →</a></section>
<section class="home-regulations"><div class="section-heading split-heading"><div><p class="eyebrow">Información importante</p><h2>Transparencia desde<br><span>el primer vistazo.</span></h2></div><p>Referencias normativas para comprender el contexto chileno del proyecto. La propuesta visual no acredita cumplimiento legal.</p></div><div class="rules-grid">
<a href="normativa.html"><small>Marco bursátil</small><h3>Ley N.º 18.045</h3><p>Conoce el marco de referencia del mercado de valores y sus intermediarios.</p><span>Explorar normativa →</span></a>
<a href="normativa.html"><small>Seguridad y privacidad</small><h3>Datos que merecen cuidado</h3><p>Referencias a delitos informáticos y protección de datos personales. La Ley 21.719 entra en vigencia el 1 de diciembre de 2026.</p><span>Ver fuentes oficiales →</span></a></div></section>'''
write_page('index.html','Inicio',section('inicio')+quick+promotion)
print('Generadas 8 páginas HTML estáticas.')
