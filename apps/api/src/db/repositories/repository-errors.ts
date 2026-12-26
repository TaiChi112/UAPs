export class RepositoryNotFoundError extends Error {
  readonly resource: string;

  constructor(resource: string) {
    super(`${resource} not found`);
    this.name = "RepositoryNotFoundError";
    this.resource = resource;
  }
}
