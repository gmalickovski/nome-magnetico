import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const layoutsDir = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(layoutsDir, '..');

describe('AppLayout.astro e unificação DEV-263 / DEV-282', () => {
  it('usa AppDesktopHeader no layout, move AvatarMenu e Logo da sidebar para o header', () => {
    const appLayoutFile = path.join(layoutsDir, 'AppLayout.astro');
    const appLayoutSrc = readFileSync(appLayoutFile, 'utf8');
    assert.match(appLayoutSrc, /import AppDesktopHeader/);
    assert.match(appLayoutSrc, /<AppDesktopHeader/);
    assert.match(appLayoutSrc, /slot name="header-actions"/);

    // Sidebar deve conter AppSidebarLogout e não deve conter Logo nem AvatarMenu
    const shellSidebarSrc = readFileSync(
      path.join(srcRoot, 'frontend', 'components', 'app', 'AppShellSidebar.astro'),
      'utf8',
    );
    const asideMatch = shellSidebarSrc.match(/<aside[\s\S]*?<\/aside>/);
    assert.ok(asideMatch, 'AppShellSidebar deve conter <aside>');
    assert.match(appLayoutSrc, /import AppShellSidebar/);
    assert.match(appLayoutSrc, /<AppShellSidebar id="app-sidebar"[\s\S]*?<\/AppShellSidebar>/);
    assert.match(appLayoutSrc, /<AppSidebarLogout/);
    assert.doesNotMatch(asideMatch[0], /<AvatarMenu/);
    assert.doesNotMatch(asideMatch[0], /logo-nm-header\.svg/);

    // AppDesktopHeader deve importar AvatarMenu e ter classes de posicionamento
    const headerFile = path.join(srcRoot, 'frontend', 'components', 'app', 'AppDesktopHeader.tsx');
    const headerSrc = readFileSync(headerFile, 'utf8');
    assert.match(headerSrc, /import AvatarMenu/);
    assert.match(headerSrc, /<AvatarMenu/);
    assert.match(headerSrc, /app-fixed-header/);
    assert.match(headerSrc, /logo-nm-header\.svg/);

    // Não deve conter links de navegação no header desktop
    assert.doesNotMatch(appLayoutSrc, /headerBackHref/);
    assert.doesNotMatch(appLayoutSrc, /headerBackLabel/);
  });

  it('sidebar desktop expande sobreposta ao passar o mouse (z-50, hover:w-60) revelando rótulos sem empurrar página ou header', () => {
    const appLayoutFile = path.join(layoutsDir, 'AppLayout.astro');
    const appLayoutSrc = readFileSync(appLayoutFile, 'utf8');
    const shellSidebarSrc = readFileSync(
      path.join(srcRoot, 'frontend', 'components', 'app', 'AppShellSidebar.astro'),
      'utf8',
    );
    const sidebarMatch = shellSidebarSrc.match(/<aside[\s\S]*?<\/aside>/);
    assert.ok(sidebarMatch, 'sidebar deve existir');
    const sidebarHtml = sidebarMatch[0];

    assert.match(appLayoutSrc, /<AppShellSidebar id="app-sidebar"/);
    assert.match(sidebarHtml, /hidden lg:flex fixed inset-y-0 left-0 z-50 w-20/);
    assert.match(sidebarHtml, /hover:w-60/);
    assert.match(sidebarHtml, /transition-\[width/);
    assert.match(sidebarHtml, /group-hover:opacity-100/);
    assert.doesNotMatch(sidebarHtml, /sr-only/);

    assert.match(appLayoutSrc, /lg:ml-20/);
    assert.doesNotMatch(appLayoutSrc, /--sidebar-w/);

    const cssFile = path.join(srcRoot, 'styles', 'global.css');
    const cssSrc = readFileSync(cssFile, 'utf8');
    assert.match(cssSrc, /@media \(min-width: 1024px\)[\s\S]*\.nm-chat-shell[\s\S]*left:\s*5rem/);
    assert.doesNotMatch(cssSrc, /\.nm-chat-shell\s*\{\s*left:\s*var\(--sidebar-w/);

    const desktopHeaderSrc = readFileSync(
      path.join(srcRoot, 'frontend', 'components', 'app', 'AppDesktopHeader.tsx'),
      'utf8'
    );
    assert.match(desktopHeaderSrc, /\bz-40\b/);
  });

  it('tablet (<lg) usa dock/header mobile; desktop (≥lg) usa sidebar + header fixo', () => {
    const appLayoutSrc = readFileSync(path.join(layoutsDir, 'AppLayout.astro'), 'utf8');
    const dockLayoutSrc = readFileSync(
      path.join(srcRoot, 'frontend', 'components', 'app', 'chat', 'mobile-dock-layout.ts'),
      'utf8'
    );
    const mobileHeaderSrc = readFileSync(
      path.join(srcRoot, 'frontend', 'components', 'app', 'AppMobileHeader.tsx'),
      'utf8'
    );
    const desktopHeaderSrc = readFileSync(
      path.join(srcRoot, 'frontend', 'components', 'app', 'AppDesktopHeader.tsx'),
      'utf8'
    );

    assert.match(dockLayoutSrc, /lg:hidden mobile-chat-dock-root/);
    assert.match(mobileHeaderSrc, /lg:hidden/);
    assert.match(desktopHeaderSrc, /lg:flex/);
    assert.match(desktopHeaderSrc, /lg:left-20/);
    assert.match(appLayoutSrc, /hidden lg:block h-14/);

    const cssSrc = readFileSync(path.join(srcRoot, 'styles', 'global.css'), 'utf8');
    assert.match(cssSrc, /@media \(max-width: 1023px\)[\s\S]*--nm-mobile-dock-clearance/);
  });

  it('página de resultado usa ChatSidebarSection para Nome Social sem sugestões candidatas', () => {
    const file = path.join(srcRoot, 'pages', 'app', 'resultado', '[id].astro');
    const src = readFileSync(file, 'utf8');
    assert.match(src, /<ChatSidebarSection/);
    assert.doesNotMatch(src, /<NomeSocialResultado/);
  });

  it('chat posiciona ChatPdfStickyDesktop no header superior (ChatProgress) sem link de voltar e reinicia conversa após salvar/PDF', () => {
    const file = path.join(srcRoot, 'frontend', 'components', 'app', 'chat', 'NomeSocialChat.tsx');
    const src = readFileSync(file, 'utf8');
    assert.match(src, /onSaveSuccess:\s*\(\)\s*=>\s*\{[^}]*resetChat\(\)/);
    assert.match(src, /onPdfSuccess:\s*\(\)\s*=>\s*\{[^}]*resetChat\(\)/);
    assert.match(src, /handleBeforeLeave[\s\S]*?if\s*\(sessionClearedRef\.current\)\s*return/);
    assert.match(src, /trailing=\{[\s\S]*?<ChatPdfStickyDesktop/);
    assert.doesNotMatch(src, /leading=\{[\s\S]*?Minhas análises/);
  });

  it('sidebar do cliente expõe só Início, Minhas análises, Glossário e Suporte (DEV-286)', () => {
    const appLayoutFile = path.join(layoutsDir, 'AppLayout.astro');
    const appLayoutSrc = readFileSync(appLayoutFile, 'utf8');
    const sidebarItemsMatch = appLayoutSrc.match(/const sidebarItems: ShellNavItem\[\] = \[[\s\S]*?\];/);
    assert.ok(sidebarItemsMatch, 'sidebarItems deve existir');
    const sidebarItemsSrc = sidebarItemsMatch[0];
    assert.match(sidebarItemsSrc, /APP_CLIENT_NAV_LABELS\.inicio/);
    assert.match(sidebarItemsSrc, /APP_CLIENT_NAV_LABELS\.glossario/);
    assert.doesNotMatch(sidebarItemsSrc, /admin-analise/);
    assert.doesNotMatch(sidebarItemsSrc, /Área do Analista/);
    assert.doesNotMatch(sidebarItemsSrc, /\/blog/);
    const shellMatch = appLayoutSrc.match(/<AppShellSidebar id="app-sidebar"[\s\S]*?<\/AppShellSidebar>/);
    assert.ok(shellMatch, 'AppShellSidebar deve existir');
    assert.match(shellMatch[0], /href="\/blog"/);
  });

  it('ChatProgress usa container flex centralizado e ChatRestartButton usa IconRotateCcw com tons dourados', () => {
    const progressFile = path.join(srcRoot, 'frontend', 'components', 'app', 'chat', 'ChatProgress.tsx');
    const sharedPanelFile = path.join(srcRoot, 'frontend', 'components', 'shared', 'chat-ui', 'ChatAnalysisPanel.tsx');
    const progressSrc = readFileSync(progressFile, 'utf8') + '\n' + readFileSync(sharedPanelFile, 'utf8');
    assert.match(progressSrc, /shared\/chat-ui\/ChatAnalysisPanel/);
    assert.match(progressSrc, /flex-1 min-w-0 flex items-center justify-center/);
    assert.match(progressSrc, /max-w-2xl/);

    const restartFile = path.join(srcRoot, 'frontend', 'components', 'app', 'chat', 'ChatRestartButton.tsx');
    const restartSrc = readFileSync(restartFile, 'utf8');
    assert.match(restartSrc, /import \{ IconRotateCcw \} from '\.\/MobileChatDockIcons/);
    assert.match(restartSrc, /border-\[\#D4AF37\]/);
    assert.match(restartSrc, /text-\[\#D4AF37\]/);
  });

  it('botões Nova Análise, Começar Agora e painel /app levam ao chat /app/analise/nome-social (mobile e desktop)', () => {
    const analisesFile = path.join(srcRoot, 'pages', 'app', 'analises', 'index.astro');
    const workspaceFile = path.join(srcRoot, 'frontend', 'components', 'app', 'analises', 'MyAnalysesWorkspace.tsx');
    const analisesCombined = readFileSync(analisesFile, 'utf8') + '\n' + readFileSync(workspaceFile, 'utf8');
    const anchors = analisesCombined.match(/<a\b[\s\S]*?<\/a>/g) ?? [];
    const novaAnaliseAnchors = anchors.filter((a) => a.includes('+ Nova Análise'));
    const comecarAnchors = anchors.filter((a) => a.includes('Começar Agora'));

    assert.equal(novaAnaliseAnchors.length, 1, 'o CTA desktop permanece; o mobile usa o header compartilhado');
    for (const a of novaAnaliseAnchors) {
      assert.match(a, /href="\/app\/analise\/nome-social"/);
      assert.doesNotMatch(a, /href="\/app"/);
    }
    const mobileHeader = readFileSync(path.join(srcRoot, 'frontend', 'components', 'app', 'AppMobileHeader.tsx'), 'utf8');
    assert.match(mobileHeader, /lg:hidden/);
    assert.match(mobileHeader, /href="\/app\/analise\/nome-social"/);
    // DEV-317: o nome da ação fica no aria-label. DEV-362: o botão escrito tem prioridade quando cabe;
    // senão, círculo com ícone do tamanho do avatar. O texto nunca quebra.
    assert.match(mobileHeader, /cabeTexto \?/);
    assert.match(mobileHeader, /whitespace-nowrap/);
    assert.match(mobileHeader, /h-8 w-8 items-center justify-center rounded-full bg-\[#D4AF37\]/);
    assert.match(mobileHeader, /aria-label=\{hasUnfinishedSession \? 'Retomar análise' : 'Nova análise'\}/);
    assert.match(readFileSync(analisesFile, 'utf8'), /showMobileAnalysisCta=\{!isLocked && hasAnyPaidAccess\}/);

    assert.equal(comecarAnchors.length, 1);
    assert.match(comecarAnchors[0], /href="\/app\/analise\/nome-social"/);
    assert.doesNotMatch(comecarAnchors[0], /href="\/app"/);

    const dashboardFile = path.join(srcRoot, 'frontend', 'components', 'app', 'dashboard', 'AppDashboard.tsx');
    const dashboardSrc = readFileSync(dashboardFile, 'utf8');
    assert.match(dashboardSrc, /href="\/app\/analise\/nome-social"/);

    const appIndexFile = path.join(srcRoot, 'pages', 'app', 'index.astro');
    const appIndexSrc = readFileSync(appIndexFile, 'utf8');
    assert.match(appIndexSrc, /slot="header-actions"[\s\S]{0,120}href="\/app\/analise\/nome-social"/);
    assert.doesNotMatch(appIndexSrc, /admin-analise|Área do Analista/);
  });

  it('chat não adiciona bolha de resumo ao selecionar opção e container de nomes usa largura total', () => {
    const chatFile = path.join(srcRoot, 'frontend', 'components', 'app', 'chat', 'NomeSocialChat.tsx');
    const chatSrc = readFileSync(chatFile, 'utf8');
    assert.doesNotMatch(chatSrc, /buildPostSuggestionChoiceBlock/);
    assert.match(chatSrc, /if \(msg\.id\.startsWith\('sug-choice-'\)\) return null;/);
    // DEV-317: sem balão pai; os containers de sugestões ficam soltos na largura total.
    assert.doesNotMatch(chatSrc, /eyebrow="OPÇÕES HARMONIZADAS"/);
    assert.match(chatSrc, /<div key=\{msg\.id\} className="w-full my-2 animate-fade-in">\s*<SuggestionPicker/);
  });

  it('painel lateral desktop usa título Painel de análise e bolinha dourada condicional na seleção', () => {
    const chromeFile = path.join(srcRoot, 'frontend', 'components', 'app', 'chat', 'ChatSidebarPanelChrome.tsx');
    const sharedPanelFile = path.join(srcRoot, 'frontend', 'components', 'shared', 'chat-ui', 'ChatAnalysisPanel.tsx');
    const chromeSrc = readFileSync(chromeFile, 'utf8') + '\n' + readFileSync(sharedPanelFile, 'utf8');
    assert.match(chromeSrc, /hasSelection\s*=\s*false/);
    assert.match(chromeSrc, /\{hasSelection\s*&&\s*\(/);
    assert.match(chromeSrc, /data-nm-selection-dot="true"/);
    assert.match(chromeSrc, /Painel de análise/);
    assert.doesNotMatch(chromeSrc, /Painel de leitura/i);

    const chatFile = path.join(srcRoot, 'frontend', 'components', 'app', 'chat', 'NomeSocialChat.tsx');
    const chatSrc = readFileSync(chatFile, 'utf8');
    assert.match(chatSrc, /<ChatSidebarPanelChrome[\s\S]*?hasSelection=\{Boolean\(activeSuggestionId\)\}/);
  });

  it('seções do painel de análise usam textos introdutórios sem tile escuro e exibem quantidade = N nos títulos', () => {
    const topicSrc =
      readFileSync(path.join(srcRoot, 'frontend', 'components', 'app', 'chat', 'ReadingTopicCard.tsx'), 'utf8') +
      '\n' +
      readFileSync(path.join(srcRoot, 'frontend', 'components', 'shared', 'chat-ui', 'ReadingTopicCard.tsx'), 'utf8');
    assert.match(topicSrc, /typeof count === 'number'/);
    assert.match(topicSrc, /=\s*\{count\}/);

    const summarySrc = readFileSync(path.join(srcRoot, 'frontend', 'components', 'app', 'chat', 'ChatReadingSummaryPanel.tsx'), 'utf8');
    assert.doesNotMatch(summarySrc, /title="Bloqueios energéticos"/);
    assert.doesNotMatch(summarySrc, /O raio-x vibracional/);
    assert.doesNotMatch(summarySrc, /BlockAnalysisCard/);
    assert.match(summarySrc, /<TriangleVisualization[\s\S]*?onlyVida/);
    assert.match(summarySrc, /title="Débitos kármicos"[\s\S]*?count=\{debitosCarmicos\.length\}/);
    assert.match(summarySrc, /title="Lições kármicas"[\s\S]*?count=\{licoesCarmicas\.length\}/);
    assert.match(summarySrc, /title="Tendências ocultas"[\s\S]*?count=\{tendenciasOcultas\.length\}/);

    const debtsSrc = readFileSync(path.join(srcRoot, 'frontend', 'components', 'app', 'KarmicDebts.tsx'), 'utf8');
    assert.doesNotMatch(debtsSrc, /nm-floating-tile/);
    assert.match(debtsSrc, /Débitos Kármicos \(números 13, 14, 16 e 19\)/);

    const lessonsSrc = readFileSync(path.join(srcRoot, 'frontend', 'components', 'app', 'KarmicLessons.tsx'), 'utf8');
    assert.doesNotMatch(lessonsSrc, /\{licoes\.length\} \{licoes\.length === 1 \? 'Lição Kármica'/);
    assert.match(lessonsSrc, /Lições Kármicas correspondem aos números de 1 a 9 que estão ausentes/);

    const hiddenSrc = readFileSync(path.join(srcRoot, 'frontend', 'components', 'app', 'HiddenTendencies.tsx'), 'utf8');
    assert.doesNotMatch(hiddenSrc, /\{tendencias\.length\} tendência\(s\) oculta\(s\)/);
    assert.match(hiddenSrc, /Tendências Ocultas surgem quando um mesmo número de 1 a 9 aparece 4 ou mais vezes/);

    const triSrc = readFileSync(path.join(srcRoot, 'frontend', 'components', 'app', 'TriangleVisualization.tsx'), 'utf8');
    assert.doesNotMatch(triSrc, /nm-vida-intro-container/);
    assert.doesNotMatch(triSrc, /setExpandido/);
    assert.match(triSrc, /<h3 className="font-cinzel font-bold text-\[#e5e2e1\] leading-snug break-words text-left">\s*Bloqueios <span className="text-\[#f2ca50\]">= \{bloqueiosFiltrados\.length\}<\/span>\s*<\/h3>/);
    assert.match(triSrc, /border-red-500\/30 bg-red-500\/10[\s\S]*?✓ Não possui bloqueios neste triângulo/);
    assert.match(triSrc, /<h3 className="font-cinzel font-bold text-\[#e5e2e1\] leading-snug break-words text-left">\s*Arcanos\s*<\/h3>/);
    assert.match(triSrc, /border-purple-500\/30 bg-purple-500\/10[\s\S]*?w-12 h-12 rounded-full[\s\S]*?Arcano Regente \{regenteNumero\}/);
    assert.match(triSrc, /border-purple-500\/30 bg-purple-500\/10[\s\S]*?w-12 h-12 rounded-full[\s\S]*?Arcano de Trânsito \{arcanoTransito\.numero\}[\s\S]*?Sequência de Passagem \(Cronologia\)/);
  });

  it('gráficos da Estrela Cabalística e Mapa de Alinhamento usam fonte mínima legível, legenda próxima e explicam as 5 pontas', () => {
    const typographySrc = readFileSync(path.join(srcRoot, 'styles', 'app-typography.css'), 'utf8');
    assert.match(typographySrc, /--nm-type-min-legible:\s*0\.75rem/);
    assert.match(typographySrc, /--nm-card-safe-inset:\s*0\.375rem/);
    assert.match(typographySrc, /--nm-type-chart-label:\s*32px/);
    assert.match(typographySrc, /--nm-type-chart-number:\s*var\(--nm-type-chart-label\)/);
    assert.match(typographySrc, /--nm-type-chart-label:\s*24px/);
    assert.match(typographySrc, /\.nm-score-eyebrow/);
    assert.match(typographySrc, /\.nm-reading-item-title\s*\{\s*font-size:\s*var\(--nm-type-h4\)/);
    assert.match(typographySrc, /@container \(min-width:\s*28rem\)/);

    const frameSrc = readFileSync(path.join(srcRoot, 'frontend', 'components', 'landing', 'ProductResultFrame.tsx'), 'utf8');
    // DEV-359: estrela só com números em círculos (quadro justo) e legenda dos 5 pontos logo abaixo.
    assert.match(frameSrc, /168 92 464 424/);
    assert.match(frameSrc, /Os cinco números da estrela/);
    // O desenho do triângulo não muda: quem lê amplia.
    const trianguloSrc = readFileSync(path.join(srcRoot, 'frontend', 'components', 'app', 'TriangleVisualization.tsx'), 'utf8');
    assert.match(trianguloSrc, /<ZoomTriangulo key=[\s\S]*?<ChatLifeTriangleSvg/);
    const zoomSrc = readFileSync(path.join(srcRoot, 'frontend', 'components', 'app', 'ZoomTriangulo.tsx'), 'utf8');
    assert.match(zoomSrc, /!raizRef\.current\?\.contains/);
    assert.match(zoomSrc, /e\.key !== 'Escape'[\s\S]*?e\.preventDefault\(\)/);
    // Dois dedos ampliam só o triângulo: o ouvinte precisa poder barrar o zoom da página.
    assert.match(zoomSrc, /addEventListener\('touchmove', mover, \{ passive: false \}\)/);
    // No computador o zoom fica numa janela própria, no corpo da página, com botão de fechar.
    assert.match(zoomSrc, /createPortal\([\s\S]*?<Modal open onClose=\{fecharJanela\}[\s\S]*?document\.body/);
    assert.match(zoomSrc, /<BotaoIcone ref=\{fecharRef\} rotulo="Fechar" icone="fechar"/);
    // Controles de janela de zoom: roda do mouse, arraste, duplo clique e ajustar.
    assert.match(zoomSrc, /addEventListener\('wheel', aoRodar, \{ passive: false \}\)/);
    assert.match(zoomSrc, /onDoubleClick=[\s\S]*?\{\.\.\.arraste\}/);
    // No celular não há botão nem texto: só a pinça. O botão é um ícone, apenas com mouse.
    assert.match(zoomSrc, /\{computador && \(/);
    assert.doesNotMatch(zoomSrc, /Toque para|Toque fora para|Clique fora/);
    const estilos = [...frameSrc.matchAll(/<style>\{`([\s\S]*?)`\}<\/style>/g)].map((m) => m[1]!);
    assert.ok(estilos.length > 0);
    for (const css of estilos) assert.doesNotMatch(css, /[<>&"']/, 'o SSR escapa estes caracteres e quebra a hidratação');
    assert.match(frameSrc, /isDemo \? 'mt-8 sm:mt-10' : 'mt-5 sm:mt-6'/);

    const radarSrc = readFileSync(path.join(srcRoot, 'frontend', 'components', 'app', 'chat', 'ReadingRadar.tsx'), 'utf8');
    assert.match(radarSrc, /const RADIUS = 168/);
    // DEV-510: as pontas usam o token numérico legível; os nomes agora ficam
    // na tabela semântica junto dos valores e da variação, não em rótulos do SVG.
    assert.match(radarSrc, /className="nm-radar-value"/);
    assert.match(radarSrc, /<table className="[^"]*\btext-xs\b/);
    assert.match(radarSrc, /scope="col"[^>]*>Eixo<\/th>/);
    assert.match(radarSrc, /scope="row"[\s\S]*?\{label\}/);
    assert.match(radarSrc, /scope="col"[^>]*>Variação<\/th>/);
    assert.doesNotMatch(radarSrc, /function splitRadarLabelLines/);

    const starPanelSrc = readFileSync(path.join(srcRoot, 'frontend', 'components', 'app', 'chat', 'ChatHarmonyStarPanel.tsx'), 'utf8');
    assert.match(starPanelSrc, /leitura\.significadoEstrela\[item\.key\]/);
    assert.match(starPanelSrc, /nm-reading-item-title[\s\S]*?text-\[#f2ca50\]/);
    assert.match(starPanelSrc, /activeVisual\.text/);

    const sidebarSectionSrc = readFileSync(path.join(srcRoot, 'frontend', 'components', 'app', 'chat', 'ChatSidebarSection.tsx'), 'utf8');
    assert.match(sidebarSectionSrc, /RADAR_AXES_EXPLANATIONS/);
    assert.match(sidebarSectionSrc, /nm-reading-item-title[\s\S]*?text-\[#f2ca50\]/);
    assert.match(sidebarSectionSrc, /activeVisual\.text/);
  });

  it('header desktop já renderiza o logo à esquerda na entrevista (/app/analise) sem deslizar sobre a barra', () => {
    const appLayoutSrc = readFileSync(path.join(layoutsDir, 'AppLayout.astro'), 'utf8');
    assert.match(appLayoutSrc, /logoAlignLeft=\{isActive\('\/app\/analise'\)\}/);

    const headerSrc = readFileSync(path.join(srcRoot, 'frontend', 'components', 'app', 'AppDesktopHeader.tsx'), 'utf8');
    assert.match(headerSrc, /const isLogoLeft = Boolean\(logoAlignLeft \|\| hasProgress\)/);
    const logoLinkMatch = headerSrc.match(/<a[\s\S]*?href=\{homeHref\}[\s\S]*?>/);
    assert.ok(logoLinkMatch, 'link do logo deve existir');
    assert.doesNotMatch(logoLinkMatch[0], /transition-all/);
  });

  it('painel mobile centraliza os cards com espaçamento lateral simétrico e botão fechar X sem círculo', () => {
    const mobileSheetSrc = readFileSync(
      path.join(srcRoot, 'frontend', 'components', 'app', 'chat', 'MobileReadingBottomSheet.tsx'),
      'utf8',
    );
    assert.match(mobileSheetSrc, /chat-scroll-pane overscroll-contain text-\[#E5E2E1\]"\s*>\s*<div className="w-full mx-auto px-4 py-3 pb-4">\s*<ChatSidebarSection/);
    const closeBtnMatch = mobileSheetSrc.match(/<button\s+type="button"\s+onClick=\{\(\) => onClose\('x'\)\}[\s\S]*?<\/button>/);
    assert.ok(closeBtnMatch, 'botão de fechar mobile deve existir');
    assert.doesNotMatch(closeBtnMatch[0], /rounded-full border/);
    assert.match(closeBtnMatch[0], /bg-transparent text-\[#e5e2e1\]\/80 hover:text-\[#f2ca50\]/);
  });

  it('Hero do /app exibe círculo grande à direita, pílulas sem Mapa Cabalístico, setas sutis, carrossel cronológico, teia dinâmica ampliada e checklist 6 passos', () => {
    const dashboardSrc = readFileSync(
      path.join(srcRoot, 'frontend', 'components', 'app', 'dashboard', 'AppDashboard.tsx'),
      'utf8',
    );
    assert.doesNotMatch(dashboardSrc, /Alternar nome exibido no score/);
    assert.doesNotMatch(dashboardSrc, /Mapa Cabalístico/);
    assert.doesNotMatch(dashboardSrc, /Treine o traçado/);
    assert.doesNotMatch(dashboardSrc, /recommendedReading/);
    assert.doesNotMatch(dashboardSrc, /Explorar no glossário/);
    assert.doesNotMatch(dashboardSrc, /bg-\[#131313\]\/60/);
    assert.doesNotMatch(dashboardSrc, /bg-\[#131313\]\/80/);
    assert.match(dashboardSrc, /lg:grid-cols-\[minmax\(0,1fr\)_300px\]/);
    assert.match(dashboardSrc, /lg:order-1[\s\S]*lg:order-2/);
    assert.match(dashboardSrc, /lg:h-\[280px\] lg:w-\[280px\]/);
    assert.match(dashboardSrc, /activeVisual\.badgeClass/);
    assert.match(dashboardSrc, /Harmônica \/ Favorável/);
    assert.match(dashboardSrc, /As 5 pontas da estrela/);
    assert.match(dashboardSrc, /text-xs sm:text-sm font-medium tracking-wide/);
    assert.match(dashboardSrc, /canGoPrev/);
    assert.match(dashboardSrc, /canGoNext/);
    assert.match(dashboardSrc, /bg-transparent/);
    assert.match(dashboardSrc, /Jornada de Ativação/);
    assert.match(dashboardSrc, /Grau de Vibração/);
    assert.match(dashboardSrc, /role="progressbar"/);
    assert.match(dashboardSrc, /showChecklistCard/);
    assert.match(dashboardSrc, /variant="dashboard"/);
    assert.match(dashboardSrc, /showNumericLabels=\{Boolean\(activeHarmonizedAxes\)\}/);
    assert.match(dashboardSrc, /<h2 className="mb-2 font-cinzel text-lg font-bold text-\[#e5e2e1\]">\s*<GlossaryInlineTerm slug="mapa-vibracional">Mapa Vibracional/);
    assert.match(dashboardSrc, /borderColor: `\$\{activeVisual\.stroke\}59`/);
    assert.match(dashboardSrc, /nm-reading-card flex flex-col justify-between rounded-2xl bg-\[#1C1C1C\]/);
    assert.match(dashboardSrc, /if \(offerDismissed \|\| props\.isAdmin\) return false;/);
    assert.match(dashboardSrc, /text-\[#f2ca50\] break-words sm:truncate sm:text-lg/);
    assert.match(dashboardSrc, /item\.key === 'destino' \? 'col-span-2 sm:col-span-1'/);
    assert.match(dashboardSrc, /Mapa Vibracional[\s\S]*Jornada de Ativação/);
    assert.match(dashboardSrc, /Abrir Painel/);
    assert.match(dashboardSrc, /rowVisual\.barGradient/);
    assert.match(dashboardSrc, /label="Baixar PDF"/);
    assert.match(dashboardSrc, /Ver Painel de Análise/);
    assert.match(dashboardSrc, /Análise anterior/);
    assert.match(dashboardSrc, /Próxima análise/);
    assert.match(dashboardSrc, /Favoritar esta análise como principal do dashboard/);

    const appIndexSrc = readFileSync(path.join(srcRoot, 'pages', 'app', 'index.astro'), 'utf8');
    assert.doesNotMatch(appIndexSrc, /Mapa Cabalístico/);
    assert.match(appIndexSrc, /\[birthSlide, \.\.\.paidSlides\]/);

    const checklistApiSrc = readFileSync(path.join(srcRoot, 'pages', 'api', 'analyses', 'checklist.ts'), 'utf8');
    assert.match(checklistApiSrc, /checklist_by_slide/);
    assert.match(checklistApiSrc, /ChecklistBodySchema\.safeParse/);

    const analisesSrc = readFileSync(path.join(srcRoot, 'pages', 'app', 'analises', 'index.astro'), 'utf8');
    assert.match(analisesSrc, /<MyAnalysesWorkspace/);
    assert.match(analisesSrc, /class="nm-chat-shell"/);

    const savedViewSrc = readFileSync(
      path.join(srcRoot, 'backend', 'numerology', 'saved-analyses-view.ts'),
      'utf8',
    );
    assert.match(savedViewSrc, /buildSynthesizedBirthAnalysisItem/);
    assert.match(savedViewSrc, /vidaBloqueiosCodigos/);

    const workspaceSrc = readFileSync(
      path.join(srcRoot, 'frontend', 'components', 'app', 'analises', 'MyAnalysesWorkspace.tsx'),
      'utf8',
    );
    assert.match(workspaceSrc, /favorite-analysis-btn/);
    assert.match(workspaceSrc, /<ScoreCardRow/);
    assert.match(workspaceSrc, /<LifeTriangleBlockBadge/);
    assert.match(workspaceSrc, /<PDFFeedbackButton/);
    assert.match(workspaceSrc, /<ChatSidebarSection/);
    assert.match(workspaceSrc, /<MobileDockActionBridge/);
    assert.match(workspaceSrc, /<MobileReadingBottomSheet/);
    assert.match(workspaceSrc, /Painel de análise/);
    assert.doesNotMatch(workspaceSrc, /data-nm-selection-dot/);
    assert.doesNotMatch(workspaceSrc, /mais recente primeiro/);
    assert.match(workspaceSrc, /onToggleExpand=\{\(\) => setPanelExpanded/);
    assert.doesNotMatch(workspaceSrc, /Relatório completo/);

    const harmonyScoreSrc =
      readFileSync(path.join(srcRoot, 'frontend', 'components', 'app', 'chat', 'ChatHarmonyScoreCard.tsx'), 'utf8') +
      '\n' +
      readFileSync(path.join(srcRoot, 'frontend', 'components', 'shared', 'chat-ui', 'ChatAnalysisPanel.tsx'), 'utf8');
    const idxHarm = harmonyScoreSrc.indexOf('Nome harmonizado (Potencial)');
    const idxBirth = harmonyScoreSrc.indexOf('Nome de nascimento (Nota Hoje)');
    assert.ok(idxHarm !== -1 && idxBirth !== -1 && idxHarm < idxBirth);
    assert.match(harmonyScoreSrc, /emphasize/);

    const mobileSheetSrc = readFileSync(
      path.join(srcRoot, 'frontend', 'components', 'app', 'chat', 'MobileReadingBottomSheet.tsx'),
      'utf8',
    );
    assert.match(mobileSheetSrc, /Painel de análise/);
    assert.doesNotMatch(mobileSheetSrc, /Leitura deste nome/);

    const pickerSrc =
      readFileSync(
        path.join(srcRoot, 'frontend', 'components', 'app', 'chat', 'SuggestionPicker.tsx'),
        'utf8',
      ) +
      '\n' +
      readFileSync(
        path.join(srcRoot, 'frontend', 'components', 'shared', 'chat-ui', 'ChatSuggestionCard.tsx'),
        'utf8',
      );
    assert.match(pickerSrc, /showBlockBadgeInTags/);
  });

  it('Painel de análise (/app/resultado/[id]) reutiliza ChatSidebarSection sem NomeAtualResultado legado e suporta ?modo=nascimento', () => {
    const resultadoSrc = readFileSync(
      path.join(srcRoot, 'pages', 'app', 'resultado', '[id].astro'),
      'utf8',
    );
    assert.doesNotMatch(resultadoSrc, /NomeAtualResultado/);
    assert.match(resultadoSrc, /modo'\)\s*===\s*'nascimento'/);
    assert.match(resultadoSrc, /const isSocialSummaryView = isNomeSocial \|\| isAnaliseGratuita \|\| isFree;/);
    assert.match(resultadoSrc, /<ChatSidebarSection/);
  });
});
