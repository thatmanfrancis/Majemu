declare module "@mono.co/connect.js" {
  export default class Connect {
    constructor(config: {
      key: string;
      scope: "auth";
      data: { customer: { name: string; email: string } };
      reference?: string;
      onSuccess: (result: { code: string }) => void;
      onClose?: () => void;
      onLoad?: () => void;
    });
    setup(): void;
    open(): void;
  }
}
