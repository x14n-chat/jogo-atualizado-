# Jogo Teste — Laboratório 3D

Protótipo independente para experimentar modelos 3D, iluminação cinematográfica e cenários interativos no navegador.

## Executar

```bash
npm install
npm run dev
```

Abra o endereço mostrado pelo Vite. O visualizador permite carregar um GLB local, inspecionar o modelo com órbita e alternar sua animação quando disponível.

## Arquitetura

- Three.js: cena, câmera, iluminação e visualização GLB.
- Clay: pipeline externo para geração e otimização de objetos 3D próprios; requer GPU compatível e configuração separada.
- Dioramas: referência de iluminação e composição. Código MIT; assets CC BY 4.0 exigem atribuição.

Referências: [Clay](https://github.com/OpenX-Inc/clay) · [Dioramas](https://github.com/blendi-remade/dioramas).

Não inclui geração hospedada ou dependência obrigatória de GPU. Use apenas modelos próprios ou licenciados para o uso pretendido.

## Gerar a partir de imagem (Clay)

1. Implante um backend GPU compatível seguindo a documentação oficial do [Clay](https://github.com/OpenX-Inc/clay). A geração não roda no navegador e uma VPS somente com CPU não é suficiente.
2. Copie `.env.example` para `.env` e preencha `CLAY_BACKEND_URL` com a URL base do backend implantado. Use um endpoint que você controla. Não compartilhe as credenciais.
3. Reinicie `npm run dev`, abra o painel e escolha um PNG ou JPG de até 10 MB. Ao clicar em Gerar, o painel local envia a imagem ao backend configurado, recebe o GLB, valida e abre o modelo.
4. Baixe o GLB pelo painel. Exportação FBX ainda não está integrada.

O indicador é indeterminado durante a inferência porque a API Clay não informa porcentagem. O proxy aceita uma geração de cada vez e o prazo máximo é 15 minutos. O painel/API é destinado ao uso local, não à exposição pública. Sem backend configurado, a geração exibe uma mensagem de configuração; a importação GLB continua funcionando.

### Prévia Canvas por HTTPS

No painel, abra Diagnóstico do Clay e copie o campo `origin` do evento `health-check`. Para uma prévia HTTPS confiável que você controla, inclua exatamente esse valor em `CLAY_ALLOWED_ORIGINS` no `.env` (sem barra final). Reinicie o Vite. A API continua vinculada ao host local e não aceita origens arbitrárias ou curingas. Não use este modo como hospedagem pública; para produção, implemente autenticação e limites por usuário.

Se o resultado for `BACKEND_NOT_CONFIGURED`, preencha também `CLAY_BACKEND_URL` com a URL de um servidor Clay GPU já implantado. O endereço não é criado automaticamente pelo painel.

## Estrutura da arena (fase 1)

- `src/engine/scene.js`: renderer Three.js, iluminação e efeitos.
- `src/world/city.js`: cidade e limites de movimentação.
- `src/player/avatar.js`: personagem padrão, importação GLB e animações idle/walk.
- `src/arena.js`: orquestração da rodada e controles.

No menu inicial da arena, importe um GLB ou FBX próprio ou licenciado. O modelo é normalizado para 2 unidades de altura; clipes com nomes idle e walk/run são detectados automaticamente. Use Girar modelo 180° se a orientação estiver invertida. O GLB ou FBX é carregado no próprio navegador. Use **Importar personagem (GLB/FBX)** para selecionar o arquivo local. Os modelos de terceiros do ZIP ficam fora do repositório. Para um modelo com texturas externas, prefira um GLB autorizado com as texturas incorporadas. Sem clipes compatíveis, o modelo permanece estático. O avatar padrão continua disponível quando não há GLB.

## Fase 2 — experiência de exploração

Adicionados minimapa, controles táteis, ajustes de sensibilidade e qualidade, sons sintetizados e texturas procedurais. A opção Personagem animado de exemplo carrega Cesium Man sob demanda pelo GitHub público: © 2017 Cesium, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [fonte](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CesiumMan). O logo é marca da Cesium. Se o download falhar, use a importação GLB local. Não inclui serviço multiplayer, banco de dados ou compras.

## Acabamento visual — atmosfera e horizonte

A arena agora dispõe de um céu procedural com nuvens, luz solar, neblina coordenada e silhuetas de montanhas ao fundo. No menu inicial, selecione **Ambiente → Dia ensolarado / Pôr do sol** para alternar a iluminação. As paisagens são geradas pelo próprio código e ficam fora da área explorável. Nenhuma textura, modelo ou serviço externo foi adicionado nesta etapa. O laboratório Clay não foi alterado.

## Exploração livre e pausa

No menu da arena, escolha **Desafio de 45 s** ou **Exploração livre** (sem limite de tempo). O botão de pausa no HUD ou a tecla P preserva o tempo e a pontuação; a opção Continuar retoma a sessão. A arena também pausa ao ocultar a aba. O laboratório Clay permanece independente.

## Fachadas procedurais

Os oito edifícios existentes ganharam quatro estilos de fachada, esquadrias, vidros coloridos, soleiras, portas proporcionais e telhados variados. Os detalhes são gerados pelo próprio código (sem recursos externos). As peças repetidas usam InstancedMesh para reduzir a quantidade de chamadas de renderização. As posições e colisões existentes não foram alteradas. Os testes de geometria e distribuição das janelas são executados por `npm test`.

## Qualidade gráfica

Em **Gráficos**, alterne entre **Leve** (sem sombras dinâmicas nem bloom), **Equilibrado** (padrão, sombras 1024 e bloom moderado) e **Alto** (sombras até 2048 e maior resolução). A resolução e as texturas respeitam os limites do dispositivo. O menu informa os valores efetivos. As alterações são somente visuais e não modificam as regras da exploração. A qualidade afeta o custo de GPU; o ganho real de FPS depende do dispositivo.

## Preferências e acessibilidade da arena

O menu salva localmente modo de exploração, sensibilidade, gráficos, ambiente, cor, som e efeitos reduzidos. **Restaurar padrões** remove somente as preferências da arena. A opção Efeitos reduzidos desliga a oscilação, a rotação e o pulso visual dos cristais (sem alterar a coleta). A configuração inicial respeita a preferência de movimento reduzido do sistema. Se o armazenamento local estiver bloqueado, a sessão continua funcionando sem salvar. Nenhum modelo, dado de partida ou credencial é armazenado.

## Ecos da Lâmina

Abra `/ecos.html` pelo Vite ou clique em **Ecos da Lâmina** no Laboratório 3D.
A exploração acontece em terra firme, com a Vila do Vale, Véspera, lagoas, bosques e povoados ligados por estradas. O terreno continua conforme o jogador anda, com setores determinísticos gerados e descartados ao redor do personagem. Ficam na memória até nove setores procedurais, além da região inicial feita à mão.

Parta rumo ao norte pela ponte. Da Vila do Vale, siga para leste pelos Campos do Moinho e pegue a estrada que segue ao norte até Véspera. O Lago dos Juncos fica a sudoeste da praça. A bifurcação a leste antes da ponte leva ao Povoado do Sul. Quatro cidades têm arquitetura e terreno próprios. **Sol de Âmbar** fica a leste do moinho, **Copa Verde** a oeste do Bosque dos Sinos, **Baía Clara** ao sul do Povoado do Sul e **Brasa Negra** ao norte de Véspera. As quatro aparecem na **Visão geral** do mapa.

Em **Configurações → Espada fora de combate**, escolha na mão, na cintura, nas costas ou oculta. A arma volta para a mão ao atacar.

O minimapa acompanha a personagem durante a exploração. Pressione **M**, toque no minimapa ou use **Mapa da região** na pausa. O mapa maior mostra o local atual e permite alternar para a visão geral das rotas da Planície.

A personagem entra na água pela margem e muda automaticamente para nado nas partes fundas. Use os controles de movimento para nadar até a outra margem. A ponte continua sendo uma travessia a pé.

O jogo usa progresso salvo no navegador. Saves do mapa antigo preservam ecos, descobertas e recordes; ao continuar, o personagem reaparece na estrada inicial do mapa terrestre. A Arena 3D continua disponível em `/arena.html`.

### Créditos dos modelos de Ecos da Lâmina

- Vegetação e rochas: [Stylized Nature MegaKit](https://quaternius.com/packs/stylizednaturemegakit.html), de Quaternius, CC0 1.0. Consulte `public/models/nature/License_Standard.txt`.
- Elfos e orcs: [Characters – Fantasy Races](https://quaternius.com/packs/charactersfantasyraces.html), de Quaternius, QAL 1.0. Consulte `public/models/races/License_Standard.txt`.
- Guarda florestal: [Modular Character Outfits – Fantasy](https://quaternius.com/packs/modularcharacteroutfitsfantasy.html), de Quaternius, CC0 1.0.
- Animações: [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) e [Universal Animation Library 2](https://quaternius.com/packs/universalanimationlibrary2.html), de Quaternius, CC0 1.0.
- Criaturas Imp e Puglin: [Bestiary – Dungeon Monsters Kit](https://quaternius.com/packs/bestiarydungeonmonsterskit.html), de Quaternius, sob a [Quaternius Asset License](https://quaternius.com/license.html).
