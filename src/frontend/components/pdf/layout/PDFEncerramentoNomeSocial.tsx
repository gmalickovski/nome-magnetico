import { Link, Path, Svg, Text, View } from '@react-pdf/renderer';
import { marked, type Token, type Tokens } from 'marked';
import { stripEmoji } from '../shared/PDFMarkdownRenderer';
import { Card, H1, SeloParte } from './PDFLayoutBlocks';
import { LAYOUT_THEME_PADRAO as theme } from './pdfLayoutTheme';

const CONCLUSAO = /^(?:conclus[aã]o(?:\s+final)?|o encerramento do seu mapa)[.!]?$/i;
const CONCLUSAO_COM_SUBTITULO = /^conclus[aã]o(?:\s+final)?\s*[:–—-]\s*/i;
const body = { fontFamily: theme.fonteTexto, fontSize: 10.5, lineHeight: 1.55, color: theme.tintaSuave };

function tituloSemNumero(texto: string): string {
  return stripEmoji(texto).trim().replace(/^\d+[.)]\s+/, '');
}

/** Mantém o subtítulo autoral quando ele diz mais do que o título da página. */
export function extrairEncerramento(texto: string): string | null {
  const headings = texto.matchAll(/^[ \t]*#{1,6}[ \t]+(.+)$/gm);
  for (const heading of headings) {
    const titulo = tituloSemNumero(heading[1]);
    if (!CONCLUSAO.test(titulo) && !/^(?:conclus[aã]o|o nome como)\b|\(conclus[aã]o\)$/i.test(titulo)) {
      continue;
    }

    const trecho = texto.slice(heading.index).trim();
    if (trecho.length <= 50) return null;

    const subtitulo = titulo.replace(CONCLUSAO_COM_SUBTITULO, '');
    const conteudo = texto.slice(heading.index + heading[0].length).trim();
    if (!conteudo) return null;

    return CONCLUSAO.test(subtitulo) || !subtitulo ? conteudo : `### ${subtitulo}\n\n${conteudo}`;
  }
  return null;
}

function inline(tokens: Token[] = []) {
  return tokens.map((token, index) => {
    switch (token.type) {
      case 'strong':
        return <Text key={index} style={{ fontFamily: theme.fonteTextoBold }}>{inline(token.tokens)}</Text>;
      case 'em':
        return <Text key={index} style={{ fontStyle: 'italic' }}>{inline(token.tokens)}</Text>;
      case 'link':
        return /^https?:\/\//i.test(token.href)
          ? <Link key={index} src={token.href} style={{ color: theme.destaqueTexto }}>{inline(token.tokens)}</Link>
          : <Text key={index}>{inline(token.tokens)}</Text>;
      case 'br':
        return '\n';
      default:
        return stripEmoji('text' in token ? token.text : token.raw);
    }
  });
}

function blocos(tokens: Token[] = [], destaque = false) {
  return tokens.map((token, index) => {
    switch (token.type) {
      case 'heading':
        return (
          <View key={index} minPresenceAhead={30}>
            <Text style={{ fontFamily: theme.fonteTitulo, color: theme.destaqueTexto, fontSize: 13, marginBottom: 7 }}>
              {inline(token.tokens)}
            </Text>
          </View>
        );
      case 'list':
        return (
          <View key={index} style={{ paddingLeft: 10, marginBottom: 5 }}>
            {(token.items as Tokens.ListItem[]).map((item, i) => (
              <View key={i} style={{ flexDirection: 'row' }}>
                <Text style={{ ...body, minWidth: 18, marginRight: 4 }}>
                  {token.ordered ? `${Number(token.start) + i}.` : '•'}
                </Text>
                <View style={{ flex: 1 }}>{blocos(item.tokens)}</View>
              </View>
            ))}
          </View>
        );
      case 'blockquote':
        return <View key={index} style={{ paddingLeft: 12 }}>{blocos(token.tokens)}</View>;
      case 'space':
      case 'hr':
        return null;
      default:
        return (
          <Text key={index} orphans={2} widows={2} style={{ ...body, fontSize: destaque ? 12 : body.fontSize, marginBottom: 7 }}>
            {'tokens' in token && token.tokens ? inline(token.tokens) : stripEmoji('text' in token ? token.text : token.raw)}
          </Text>
        );
    }
  });
}

export function PDFEncerramentoNomeSocial({ texto }: { texto: string }) {
  const tokens = marked.lexer(texto).filter((token) => token.type !== 'space' && token.type !== 'hr');
  while (tokens[0]?.type === 'heading' && CONCLUSAO.test(tituloSemNumero(tokens[0].text))) {
    tokens.shift();
  }
  // O bloco de abertura carrega o subtítulo correspondente, quando presente.
  const fimDoDestaque = tokens[0]?.type === 'heading' && tokens[1] && tokens[1].type !== 'heading' ? 2 : 1;
  const leitura = tokens.slice(fimDoDestaque);

  return (
    <>
      <SeloParte theme={theme}>Conclusão</SeloParte>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 13 }}>
        <H1 theme={theme}>O Encerramento do Seu Mapa</H1>
        <Svg width={22} height={22} viewBox="0 0 22 22">
          <Path d="M11 1 L13.5 8.5 L21 11 L13.5 13.5 L11 21 L8.5 13.5 L1 11 L8.5 8.5 Z" fill={theme.destaque} />
        </Svg>
      </View>
      <Card theme={theme} alt wrap style={{ padding: 17 }}>
        {blocos(tokens.slice(0, fimDoDestaque), true)}
      </Card>
      {leitura.length > 0 && (
        <Card theme={theme} wrap style={{ padding: 17, marginTop: 10 }}>
          {blocos(leitura)}
        </Card>
      )}
    </>
  );
}
