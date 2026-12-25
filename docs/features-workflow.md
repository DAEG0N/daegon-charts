# Daegon Features — fluxo de publicação

Seção de matérias aprofundadas a partir dos vídeos do YouTube @daegoncharts,
para tráfego, SEO e conteúdo original (também ajuda a reaplicação ao AdSense).

## Estrutura
- Índice: `/features/` (`features/index.html`)
- Matéria: `/features/<slug>/index.html`, texto estático no HTML (legível sem JS),
  vídeo embutido via youtube-nocookie com `loading="lazy"`, og:image = thumbnail
  do vídeo, links internos para charts/awards/year-end e CTA para o YouTube.
- Estilo: mesmo shell das páginas institucionais (`static-pages.css` + módulos
  do portal, como `about.html`), hero ghost e card editorial do Chart Beat
  (`assets/portal/chart-beat.css`) e cards no padrão do Chart Beat da home.
  `assets/features.css` guarda só o mínimo específico da matéria, herdando
  fonte, variáveis e temas do site. Header/footer idênticos aos das páginas
  institucionais, com FEATURES no menu. Não criar CSS paralelo nem página
  sem a pilha completa de folhas: foi o que fez a seção fugir do layout na
  estreia (sem fonte, sem cabeçalho, links azuis).
- Home: seção discreta "Daegon Features" antes do bloco About + link no rodapé.
- Sitemap: índice e cada matéria entram no `sitemap.xml`.

## Para cada vídeo novo
1. Escolher o vídeo e conferir os fatos (números só com fonte; nunca copiar a
   descrição do vídeo nem inventar views/records).
2. Escrever 600+ palavras originais em inglês: contexto, história por trás do
   ranking, dados e curiosidades verificáveis, relação com os charts do Daegon
   quando houver, links internos e CTA (assistir no YouTube, seguir @daegoncharts).
3. Gerar a página no padrão das existentes (título/descrição únicos, Article
   JSON-LD, canonical, og:image da thumbnail), adicionar card no índice e URL
   no sitemap.
4. Publicar em lotes (core primeiro: CSS + índice; depois matérias, home e
   sitemap) e verificar no ar: texto sem JS, embed, links internos, celular
   claro/escuro.
5. Reaproveitar no Instagram @daegoncharts: reel/story do vídeo com link para a
   matéria (UTM utm_source=instagram&utm_medium=reels&utm_campaign=features),
   empurrando tráfego para o site.
