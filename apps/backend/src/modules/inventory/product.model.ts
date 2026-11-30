import mongoose from 'mongoose';
const schema=new mongoose.Schema({tenantId:{type:String,required:true,index:true},isActive:{type:Boolean,default:true},sku:{type:String,required:true},barcode:{type:String,required:true},name:{type:String,required:true},costo:{type:Number,required:true,min:0},precio:{type:Number,required:true,min:0},stockMinimo:{type:Number,required:true,min:0},unidadId:{type:mongoose.Schema.Types.ObjectId},tipo:{type:String,enum:['material','mano_obra','maquinaria','subcontrato']},costoReferencia:{type:Number,min:0}},{timestamps:true});
schema.index({tenantId:1,sku:1},{unique:true});
export const ProductModel=mongoose.model('Product',schema,'products');
