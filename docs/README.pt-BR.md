# website-to-video

[English](../README.md) · [简体中文](README.zh-CN.md) · [Español](README.es.md) · **Português** · [Русский](README.ru.md)

Grave qualquer site como um vídeo com rolagem suave, um GIF ou um WebP animado para o seu README, portfólio ou redes sociais. Um único comando, sem criar conta.

```sh
npx website-to-video example.com
```

[![Gravação do site Nullarc](nullarc.webp)](https://it-company-template-pink.vercel.app/)

[![Gravação do site Corvane Geospatial](corvane.webp)](https://corvane-geospatial-demo.vercel.app/)

Os dois vídeos foram feitos com esta ferramenta: [Nullarc](https://github.com/rever273/it-company-template) e [Corvane Geospatial](https://github.com/rever273/nextjs-react-three-tailwind-geospatial).

Serve para arquivos README, portfólios, posts em redes sociais, apresentações para clientes, documentação e para guardar a aparência de um site antes de um redesign. Funciona com qualquer página pública, não só com as suas.

## Por que fica suave

Um gravador de tela filma em tempo real, então um computador sobrecarregado perde quadros. Esta ferramenta congela o relógio dentro da página, avança exatamente um quadro, captura uma imagem e repete. Animações CSS, WebGL, vídeos e contadores se movem de forma uniforme até em um notebook lento.

## Início rápido para iniciantes

1. Instale o [Node.js](https://nodejs.org) 22.12 ou mais recente. Clique em **Get Node.js**, baixe o instalador e execute-o.
2. Abra um terminal. No Windows, pressione **Win**, digite `cmd` e pressione Enter. No Mac, pressione **Cmd + Espaço**, digite `Terminal` e pressione Enter.
3. Digite esta linha e pressione Enter:

   ```sh
   npx website-to-video
   ```

4. Na primeira vez, o npm pergunta se deve instalar o pacote. Pressione **y** e Enter. Depois digite o endereço de uma página, por exemplo `en.wikipedia.org/wiki/Koala`, e responda a algumas perguntas curtas em inglês. Enter escolhe a resposta usual.
5. Espere alguns minutos. Páginas longas demoram mais. O terminal mostra a lista de arquivos. Eles ficam na pasta em que o terminal foi aberto, normalmente a sua pasta de usuário.

Você precisa do Chrome ou do Edge. Se não tiver nenhum deles, a ferramenta baixa uma única vez a própria cópia do Chrome.

## O que você recebe

Uma pasta com o nome da página, dentro de `website-to-video`:

| Arquivo | O que é |
| --- | --- |
| `video.webp` | O vídeo. O GitHub o reproduz direto no README |
| `screenshot.png` | O primeiro quadro como imagem |
| `README-snippet.md` | Markdown pronto, com o vídeo, o título e o link (para WebP e GIF) |
| `site.json` | Título, descrição, idioma, ícone e imagem social da página |

**Para colocar o vídeo no seu README,** copie a pasta para o seu projeto, cole o texto de `README-snippet.md` e confira se o caminho do vídeo está certo.

## Receitas

```sh
# Dentro de uma janela de navegador, no tema escuro
npx website-to-video example.com --frame browser --theme dark

# Em um celular
npx website-to-video example.com --frame phone

# O seu próprio site enquanto você trabalha nele
npx website-to-video localhost:3000

# Também GIF e MP4, cada arquivo com no máximo 5 MB
npx website-to-video example.com --format webp,gif,mp4 --max-size 5mb

# Parar na seção de preços e voltar ao topo, para a repetição não ter um salto
npx website-to-video example.com --to "#pricing" --loop

# Remover um botão de chat
npx website-to-video example.com --hide ".chat-button"
```

**Qual formato escolher?** WebP para um README: leve e nítido. GIF onde o WebP não é aceito: mais pesado e com menos cores. MP4 para redes sociais e apresentações: um README não reproduz um arquivo MP4 do repositório.

## Opções

| Opção | Significado | Padrão |
| --- | --- | --- |
| `--format` | `webp`, `gif`, `mp4` ou vários separados por vírgulas | `webp` |
| `--device` | `desktop`, `tablet` ou `phone` | `desktop` |
| `--viewport` | Tamanho da página no navegador, como `1280x720` | conforme o dispositivo |
| `--frame` | Moldura em volta da página: `browser` ou `phone` | nenhuma |
| `--background` | Cor atrás da moldura, como `"#ffffff"` | transparente no WebP, branco no GIF e no MP4 |
| `--theme` | `dark` ou `light`, para sites que seguem a configuração do sistema | escolha do site |
| `--to` | Onde parar: `60%`, `2400` pixels ou um seletor CSS | o fim da página |
| `--short` | Só as primeiras 10 telas, para um arquivo mais leve | desligado |
| `--duration` | Duração em segundos, de 1 a 120 | conforme a altura da página |
| `--wait` | Segundos de espera para uma animação de abertura terminar | 1 |
| `--loop` | Voltar ao topo no final | desligado |
| `--width` | Largura do vídeo em pixels | 960, tablet 640, celular 390 |
| `--fps` | Quadros por segundo, de 5 a 60 | 30 |
| `--quality` | De 10 a 100 | 75 |
| `--max-size` | Reduz a qualidade, os quadros por segundo e o tamanho para respeitar o limite. `0` remove o limite | `10mb` |
| `--hide` | Seletor CSS de algo a esconder. Pode ser usado várias vezes | nenhum |
| `--keep-banners` | Manter na imagem os avisos de cookies e os botões de chat | desligado |
| `--no-screenshot` | Não salvar `screenshot.png` | desligado |
| `--credit` | Adicionar ao trecho uma pequena linha "Recorded with" | desligado |
| `--out` | Pasta para os resultados | `website-to-video` |
| `--manual` | Abre uma janela onde primeiro você faz login ou fecha pop-ups | desligado |
| `--live` | Filma em tempo real, para páginas que ficam em branco ou congeladas | desligado |
| `--yes`, `-y` | Sem perguntas: usa as respostas usuais e só pede o endereço se faltar | desligado |
| `--browser` | Caminho do Chrome ou do Edge | detectado automaticamente |

## Se algo der errado

| O que você vê | O que fazer |
| --- | --- |
| O Windows diz que a execução de scripts foi desabilitada | Use o `cmd` em vez do PowerShell |
| Erros por causa de um endereço com `&` ou uma cor com `#` | Coloque entre aspas: `"example.com/?a=1&b=2"` |
| O site respondeu com o erro 403 ou pede para provar que você é uma pessoa | Use `--manual`: passe pela verificação você mesmo na janela e pressione Enter no terminal. Alguns sites recusam mesmo assim, e aí só um gravador de tela comum resolve |
| A página pede senha | `--manual`: faça login você mesmo e pressione Enter no terminal |
| Partes da página ficam em branco ou congeladas | Tente `--live` |
| Um pop-up cobre a página | `--hide` com o seletor CSS dele, ou `--manual` |
| O tema escuro não aparece | O site tem o próprio botão. Clique nele com `--manual` |
| O vídeo está borrado | Aumente `--max-size` ou encurte com `--short` ou `--duration` |

Os avisos de cookies são apenas escondidos. A ferramenta não clica em nada, então nunca aceita nada por você.

Imagens GIF e WebP animadas que já fazem parte da página mantêm o próprio ritmo. Alguns sites proíbem gravar o conteúdo deles, então confira antes de publicar uma página que não é sua.

## Uso no código

```sh
npm install website-to-video
```

Salve isto como `record.mjs` e execute `node record.mjs`:

```js
import { record } from 'website-to-video';

const { videos, site } = await record('https://example.com', { frame: 'browser', maxSize: '5mb' });
console.log(site.title, videos[0].file);
```

As opções têm os mesmos nomes da tabela, escritas como `maxSize` e `keepBanners`. A exceção é `--no-screenshot`: escreva `screenshot: false`. Os tipos estão incluídos.

## Mais projetos do autor

- [Nullarc](https://github.com/rever273/it-company-template): template animado em Astro para uma empresa de software. [Ver](https://it-company-template-pink.vercel.app/)
- [Corvane Geospatial](https://github.com/rever273/nextjs-react-three-tailwind-geospatial): site de uma empresa de topografia com Next.js e Three.js. [Ver](https://corvane-geospatial-demo.vercel.app/)
- Todo o resto está em [github.com/rever273](https://github.com/rever273)

Se este projeto economizou seu tempo, uma estrela ajuda outras pessoas a encontrar o projeto.

## Licença

[MIT](../LICENSE). Funciona no Windows, no macOS e no Linux. Suas páginas nunca saem do seu computador.
