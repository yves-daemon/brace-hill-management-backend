import mongoose from "mongoose";


const schecma = new mongoose.Schema({
    fullName:{
        type:String,
        required:true,
        trim:true,
    },
    class:{
        type:String,
        required:true,
        trim:true,
    }
})