# Um Mimo em Flor

[Abre o postal](https://loreanaabl.github.io/um-mimo-em-flor/) e vê o cato-de-Natal florir. Podes fazer-lhe uma festinha com o dedo ou com o rato. A dedicatória aparece quando as flores abrem e fica no ecrã para a leres ao teu ritmo.

## Como interagir

- Com o teclado, usa a tecla Tab para chegar à planta e carrega em Enter ou na barra de espaços.
- Para voltar ao início, escolhe «Voltar a ver a floração».
- Se preferires reduzir o movimento nas definições do dispositivo, o postal abre com as flores e a dedicatória já visíveis.

## Como funciona

O postal usa o desenho em SVG para criar uma nuvem de partículas. Cada ponto da planta, das flores e do vaso reage ao toque e volta ao seu lugar. A animação usa WebGL ou Canvas 2D e a dedicatória surge ao fim de cerca de quatro segundos. A animação corre no navegador. O postal usa apenas ficheiros locais e dispensa contas, instalação, serviços de IA e ferramentas de análise de visitas.

Para experimentar o postal no computador, abre `index.html` num navegador. Para o servir por HTTP, podes executar `python3 -m http.server 8000 --bind 127.0.0.1` na pasta do projeto e abrir [a página local](http://127.0.0.1:8000/).

## Publicação

O GitHub Pages serve os ficheiros da raiz do ramo `main`. A página também está pronta para o Netlify. Nesse caso, publica a raiz do projeto sem comando de compilação. O ficheiro `_headers` define os cabeçalhos para o Netlify.

A família tipográfica DM Sans está incluída ao abrigo da [SIL Open Font License 1.1](fonts/DM-Sans-LICENSE.txt).
