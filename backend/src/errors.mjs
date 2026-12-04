/** Error esperado cuyo mensaje podemos mostrar al usuario. Los del proveedor no se exponen. */
export class RequestError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'RequestError';
    this.status = status;
  }
}
