import { View, Text } from '@react-pdf/renderer';
import { BODY_FONT, BODY_FONT_BOLD } from './PDFFonts';
import {
  COR_STATUS_DIA,
  montarCalendario,
  DIAS_SEMANA_CURTOS,
  type DiaNome,
  type StatusDiaNome,
} from '../../../../shared/nome-bebe/calendario';

/** Dias possíveis do parto como calendário, com os dias reais do mês (DEV-359). */
export function PDFCalendarioDias({
  dias,
  dataPrevista,
  corPrevista,
  corTexto,
}: {
  dias: readonly DiaNome[];
  dataPrevista: string;
  corPrevista: string;
  corTexto: string;
}) {
  const meses = montarCalendario(dias, dataPrevista);
  const usados = (['bom', 'atencao', 'bloqueio'] as StatusDiaNome[]).filter((s) => dias.some((d) => d.status === s));

  const legenda = [
    ...usados.map(status => ({ ...COR_STATUS_DIA[status], rotulo: (status === 'atencao' ? '! ' : status === 'bloqueio' ? '× ' : '') + COR_STATUS_DIA[status].rotulo })),
    { fundo: corPrevista, texto: '#FFFFFF', rotulo: '• Data prevista' },
  ];
  return (
    <View wrap={false} style={{ marginTop: 5 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {meses.map(mes => (
          <View key={mes.rotulo} style={{ flex: 1 }}>
            <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 8, color: corTexto }}>{mes.rotulo}</Text>
            <View style={{ flexDirection: 'row', gap: 2 }}>
              {DIAS_SEMANA_CURTOS.map((d, i) => <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 7, color: corTexto }}>{d}</Text>)}
            </View>
            {mes.semanas.map((semana, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 2, marginTop: 1 }}>
                {semana.map((dia, j) => dia ? (
                  <View key={j} style={{ flex: 1, height: 12, justifyContent: 'center', borderRadius: 2,
                    borderWidth: 0.5, borderColor: '#8A7246', backgroundColor: COR_STATUS_DIA[dia.status].fundo }}>
                    <Text style={{ textAlign: 'center', fontFamily: BODY_FONT_BOLD, fontSize: 7, color: COR_STATUS_DIA[dia.status].texto }}>
                      {dia.dia}{dia.status === 'atencao' ? '!' : dia.status === 'bloqueio' ? '×' : ''}{dia.prevista ? '•' : ''}
                    </Text>
                  </View>
                ) : <View key={j} style={{ flex: 1 }} />)}
              </View>
            ))}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 6 }}>
        {legenda.map(({ fundo, rotulo }) => (
          <View key={rotulo} style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
            <View style={{ width: 8, height: 8, borderRadius: 3, backgroundColor: fundo }} />
            <Text style={{ fontFamily: BODY_FONT, fontSize: 7.5, color: corTexto }}>{rotulo}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
