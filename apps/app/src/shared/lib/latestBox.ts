// Caixa estável com o valor mais recente: quem guarda a caixa (um kit, um transporte) lê na hora de agir, não na
// renderização. Atualize num efeito: `useEffect(() => box.set(valor), [box, valor])`.
export class LatestBox<T> {
  constructor(private value: T) {}
  set = (value: T): void => {
    this.value = value;
  };
  get = (): T => this.value;
}
