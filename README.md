# maestria-site

Site do [Maestria](https://github.com/MatheusPano/MaestrIA-rs), o cockpit para sessões do Claude Code.

HTML, CSS e JS puros, sem build. Para ver local:

```sh
python3 -m http.server 8000
```

O botão de download consulta `releases/latest` do MaestrIA-rs na API do GitHub e escolhe o arquivo do sistema de quem visita (`.dmg` no macOS, `.deb` no Linux). Os mockups animados ficam em `index.html` e `app.js`; os prints reais em `assets/shots/`.

Cada push na `main` publica no GitHub Pages (`.github/workflows/pages.yml`).
