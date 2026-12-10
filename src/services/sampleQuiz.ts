import type { Lang, Quiz } from './types';

/**
 * Hand-written sample questions used ONLY to preview the quiz player while the
 * AI service is not connected. The UI always labels them as samples.
 */
export const sampleQuiz: Record<Lang, Quiz> = {
  fr: {
    title: 'Exemple · Notions d’économie',
    questions: [
      { question: 'Selon la loi de la demande, que se passe-t-il généralement quand le prix d’un bien augmente ?',
        options: ['La quantité demandée augmente', 'La quantité demandée diminue', 'L’offre disparaît', 'Le prix se stabilise immédiatement'],
        correctIndex: 1, explanation: 'Toutes choses égales par ailleurs, un prix plus élevé réduit la quantité que les consommateurs souhaitent acheter.' },
      { question: 'Comment appelle-t-on le prix auquel la quantité offerte est égale à la quantité demandée ?',
        options: ['Le prix plancher', 'Le prix plafond', 'Le prix d’équilibre', 'Le coût marginal'],
        correctIndex: 2, explanation: 'Le prix d’équilibre est le point où les courbes d’offre et de demande se croisent.' },
      { question: 'Qu’est-ce que l’inflation ?',
        options: ['Une baisse générale des prix', 'Une hausse générale et durable des prix', 'Une hausse du taux de chômage', 'Une augmentation des exportations'],
        correctIndex: 1, explanation: 'L’inflation désigne une augmentation générale et durable du niveau des prix, qui réduit le pouvoir d’achat de la monnaie.' },
    ],
  },
  ar: {
    title: 'نموذج · مبادئ الاقتصاد',
    questions: [
      { question: 'وفقًا لقانون الطلب، ماذا يحدث عادةً عندما يرتفع سعر سلعة ما؟',
        options: ['تزداد الكمية المطلوبة', 'تنخفض الكمية المطلوبة', 'يختفي العرض', 'يستقر السعر فورًا'],
        correctIndex: 1, explanation: 'مع ثبات العوامل الأخرى، يؤدي ارتفاع السعر إلى انخفاض الكمية التي يرغب المستهلكون في شرائها.' },
      { question: 'ما اسم السعر الذي تتساوى عنده الكمية المعروضة مع الكمية المطلوبة؟',
        options: ['السعر الأدنى', 'السعر الأقصى', 'سعر التوازن', 'التكلفة الحدّية'],
        correctIndex: 2, explanation: 'سعر التوازن هو النقطة التي يتقاطع عندها منحنى العرض مع منحنى الطلب.' },
      { question: 'ما هو التضخّم؟',
        options: ['انخفاض عام في الأسعار', 'ارتفاع عام ومستمر في الأسعار', 'ارتفاع معدّل البطالة', 'زيادة الصادرات'],
        correctIndex: 1, explanation: 'التضخّم هو ارتفاع عام ومستمر في مستوى الأسعار، مما يُضعف القدرة الشرائية للعملة.' },
    ],
  },
  en: {
    title: 'Sample · Basic economics',
    questions: [
      { question: 'According to the law of demand, what usually happens when the price of a good rises?',
        options: ['Quantity demanded rises', 'Quantity demanded falls', 'Supply disappears', 'The price immediately stabilises'],
        correctIndex: 1, explanation: 'All else being equal, a higher price reduces the quantity consumers want to buy.' },
      { question: 'What is the price at which quantity supplied equals quantity demanded called?',
        options: ['Price floor', 'Price ceiling', 'Equilibrium price', 'Marginal cost'],
        correctIndex: 2, explanation: 'The equilibrium price is where the supply and demand curves cross.' },
      { question: 'What is inflation?',
        options: ['A general fall in prices', 'A general, sustained rise in prices', 'A rise in unemployment', 'An increase in exports'],
        correctIndex: 1, explanation: 'Inflation is a general and sustained increase in the price level, which reduces the purchasing power of money.' },
    ],
  },
};
