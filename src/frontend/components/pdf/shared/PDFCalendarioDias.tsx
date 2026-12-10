import { View, Text } from '@react-pdf/renderer';
import { BODY_FONT, BODY_FONT_BOLD } from './PDFFonts';
import {
  COR_STATUS_DIA,
  COR_CONTORNO_PREVISTA,
  montarCalendario,
  DIAS_SEMANA_CURTOS,
  type DiaNome,
  type StatusDiaNome,
} from '../../../../shared/nome-bebe/calendario';

/** Dias possíveis do parto como calendário, com os dias reais do mês (DEV-359). */
export function PDFCalendarioDias({
  dias,
  dataPrevista,
  corTexto,
  colunaEstreita = false,
}: {
  dias: readonly DiaNome[];
  dataPrevista: string;
  corTexto: string;
  colunaEstreita?: boolean;
}) {
  const meses = montarCalendario(dias, dataPrevista);
  const empilharMarcas = colunaEstreita && meses.length > 1;
  const usados = (['bom', 'atencao', 'bloqueio'] as StatusDiaNome[]).filter((s) => dias.some((d) => d.status === s));

  const amostraLegenda = { width: 9, height: 9, borderRadius: 1.5, flexShrink: 0 };
  const legenda = [
    ...usados.map(status => ({ ...COR_STATUS_DIA[status], rotulo: (status === 'atencao' ? '! ' : status === 'bloqueio' ? '× ' : '') + COR_STATUS_DIA[status].rotulo })),
  ];
  return (
    <View wrap={false} style={{ marginTop: 5 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {meses.map(mes => (
          <View key={mes.rotulo} style={{ flex: 1 }}>
            <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 12, color: corTexto }}>{mes.rotulo}</Text>
            <View style={{ flexDirection: 'row', gap: 2 }}>
              {DIAS_SEMANA_CURTOS.map((d, i) => <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 10, color: corTexto }}>{d}</Text>)}
            </View>
            {mes.semanas.map((semana, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 2, marginTop: 1 }}>
                {semana.map((dia, j) => dia ? (
                  <View key={j} style={{ flex: 1, minHeight: empilharMarcas ? 24 : 17,
                    flexDirection: empilharMarcas ? 'column' : 'row', gap: empilharMarcas ? 0 : 2,
                    alignItems: 'center', justifyContent: 'center', borderRadius: 2,
                    borderWidth: 0.5, borderColor: '#8A7246', backgroundColor: COR_STATUS_DIA[dia.status].fundo }}>
                    {dia.prevista && <View style={{ position: 'absolute', top: 1, right: 1, bottom: 1, left: 1, borderWidth: 1.3, borderColor: COR_CONTORNO_PREVISTA, borderRadius: 1 }} />}
                    <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 11, color: COR_STATUS_DIA[dia.status].texto }}>{dia.dia}</Text>
                    {dia.status !== 'bom' && (
                      <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10, color: COR_STATUS_DIA[dia.status].texto }}>
                        {dia.status === 'atencao' ? '!' : '×'}
                      </Text>
                    )}
                  </View>
                ) : <View key={j} style={{ flex: 1 }} />)}
              </View>
            ))}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 9, rowGap: 3, marginTop: 10 }}>
        {legenda.map(({ fundo, rotulo }) => (
          <View key={rotulo} style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
            <View style={{ ...amostraLegenda, borderWidth: 0.5, borderColor: '#8A7246', backgroundColor: fundo }} />
            <Text style={{ fontFamily: BODY_FONT, fontSize: 10, color: corTexto }}>{rotulo}</Text>
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
          <View style={{ ...amostraLegenda, borderWidth: 1.3, borderColor: COR_CONTORNO_PREVISTA }} />
          <Text style={{ fontFamily: BODY_FONT, fontSize: 10, color: corTexto }}>Data prevista</Text>
        </View>
      </View>
    </View>
  );
}
