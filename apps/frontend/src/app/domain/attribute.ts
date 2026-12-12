export class Attribute {

    private attributeId: string
    private attributeName: string
    private _short: string
    
    constructor(attributeId: string, attributeName: string, short: string ) {
        this.attributeName = attributeName
        this.attributeId = attributeId
        this._short = short
    }

    public get name(): string {
        return this.attributeName
    }

    public get short(): string {
        return this._short
    }

    public get id(): string {
        return this.attributeId
    }
  }