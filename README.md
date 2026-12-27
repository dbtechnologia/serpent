# Serpent

IPTV livre, automático e rápido: busca canais abertos do mundo todo, testa cada sinal no navegador de quem assiste, rejeita duplicados e quebrados, organiza por categoria e aprende com o uso. Tudo em um único `index.html`, sem servidor.

## Como funciona
- **`catalog.json`**: catálogo compacto (≈1,2 MB comprimido, contra ≈30 MB das fontes brutas) que o site carrega primeiro. Regerado toda semana pelo GitHub Actions a partir de `sources.json`.
- **`sources.json`**: registro das listas usadas e recusadas, com o motivo de cada uma.
- **`scripts/build-catalog.mjs`**: gera o catálogo (`node scripts/build-catalog.mjs --probe`, Node 18+, sem dependências). O relatório sai em `report.json`.
- Se o catálogo estiver velho (mais de 45 dias) ou ausente, o site busca direto na API do iptv-org.

## Política de fontes
Só entram listas públicas de canais oferecidos de graça pelos próprios donos: TV aberta, emissoras públicas e canais FAST oficiais. Listas que retransmitem canais pagos sem autorização são recusadas, e a lista de bloqueio do iptv-org (DMCA) é aplicada.

## Qualidade e formatos
- Modo **qualidade máxima** (padrão): começa na maior resolução do sinal e só desce se a rede não aguentar; escolhe a faixa de áudio de maior qualidade (sem perdas > multicanal > comum).
- Arquivos diretos são tocados sem conversão, com preferência para CAF e AIFF, depois M4A e MOV; HLS (hls.js), DASH (dash.js, carregado só quando preciso) e MP4/WebM/MP3/FLAC continuam suportados.
- **Modo leve** automático em aparelhos com pouca memória, 2 núcleos ou rede lenta: menos testes paralelos, sem miniaturas ao vivo, buffers menores.

## Publicar
Em *Settings → Pages*, escolha **Source: GitHub Actions**. O site fica em `https://dbtechnologia.github.io/serpent/` e é republicado a cada mudança na `main` e a cada catálogo novo.

## Manutenção
Uma revisão trimestral (janeiro, abril, julho e outubro) testa as listas, procura novas fontes legais, melhora qualidade e desempenho e abre um pull request.
