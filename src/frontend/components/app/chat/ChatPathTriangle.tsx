import { useMemo } from 'react';
import { calcularTrianguloVida } from '../../../../backend/numerology/triangle';
import { ChatLifeTriangleSvg } from '../../shared/chat-ui/ChatLifeTriangleSvg';
import { ZoomTriangulo } from '../ZoomTriangulo';
import ReadingTopicCard from './ReadingTopicCard';

export function ChatPathTriangle({ nome }: { nome: string }) {
  const { linhas } = useMemo(() => calcularTrianguloVida(nome), [nome]);
  return (
    <ReadingTopicCard eyebrow="Triângulo da Vida" title={nome}>
      <ZoomTriangulo titulo={`Triângulo da Vida · ${nome}`}>
        <ChatLifeTriangleSvg nome={nome} linhas={linhas} minWidthPx={0} />
      </ZoomTriangulo>
    </ReadingTopicCard>
  );
}
