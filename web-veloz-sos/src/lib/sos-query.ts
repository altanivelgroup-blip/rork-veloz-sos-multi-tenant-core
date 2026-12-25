// Limited typed query vocabulary used by the existing SOS views and server routes.
// No arbitrary SQL, collection paths, or Firebase credentials are accepted.
export type Row = Record<string, any>;
export type Result = { data: any; error: { message: string } | null; count?: number };
export type Spec = {
  table: string; op: "select" | "insert" | "upsert" | "update" | "delete";
  fields: string; filters: { key: string; op: "eq" | "neq"; value: any }[];
  order?: { key: string; ascending: boolean }; limit?: number;
  mode?: "single" | "maybeSingle"; count?: boolean; head?: boolean;
  payload?: any; onConflict?: string;
};
export class Query implements PromiseLike<Result> {
  private spec: Spec;
  constructor(table: string, private run: (spec: Spec) => Promise<Result>) {
    this.spec = {table, op:"select", fields:"*", filters:[]};
  }
  select(fields="*", options?: {count?:string;head?:boolean}) { this.spec.fields=fields; this.spec.count=options?.count==="exact" || this.spec.count; this.spec.head=options?.head; return this; }
  eq(key:string,value:any) {this.spec.filters.push({key,op:"eq",value});return this;}
  neq(key:string,value:any) {this.spec.filters.push({key,op:"neq",value});return this;}
  order(key:string,options?:{ascending?:boolean}) {this.spec.order={key,ascending:options?.ascending!==false};return this;}
  limit(limit:number) {this.spec.limit=limit;return this;}
  insert(payload:any,opts?:{count?:string}) {this.spec.op="insert";this.spec.payload=payload;this.spec.count=opts?.count==="exact";return this;}
  upsert(payload:any,opts?:{onConflict?:string}) {this.spec.op="upsert";this.spec.payload=payload;this.spec.onConflict=opts?.onConflict;return this;}
  update(payload:any) {this.spec.op="update";this.spec.payload=payload;return this;}
  delete() {this.spec.op="delete";return this;}
  single(){this.spec.mode="single";return this;}
  maybeSingle(){this.spec.mode="maybeSingle";return this;}
  then<TResult1=Result,TResult2=never>(resolve?: ((value: Result)=>TResult1|PromiseLike<TResult1>)|null,reject?:((reason:any)=>TResult2|PromiseLike<TResult2>)|null):PromiseLike<TResult1|TResult2>{
    return this.run(this.spec).then(resolve,reject);
  }
}
export function errorResult(message:string):Result{return {data:null,error:{message}};}
export function finish(rows:Row[], spec:Spec):Result {
  const count=rows.length;
  const sorted=[...rows];
  if(spec.order){const {key,ascending}=spec.order; sorted.sort((a,b)=>{const x=a[key],y=b[key]; const cmp=x===y?0:x==null?1:y==null?-1:x<y?-1:1;return ascending?cmp:-cmp;});}
  const selected=spec.limit===undefined?sorted:sorted.slice(0,spec.limit);
  if(spec.mode==="single"&&selected.length!==1)return errorResult("Expected one record");
  if(spec.mode==="maybeSingle"&&selected.length>1)return errorResult("Expected at most one record");
  return {data:spec.head?null:spec.mode?(selected[0]??null):selected,error:null,...(spec.count?{count}:{})};
}
