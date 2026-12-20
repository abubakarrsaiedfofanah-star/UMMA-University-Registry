import React from "react";
import { SafeAreaView, Text, View, StyleSheet } from "react-native";
export default function App(){
 return <SafeAreaView style={styles.page}><View style={styles.card}>
  <Text style={styles.kicker}>UMMA UNIVERSITY</Text><Text style={styles.title}>Registry Mobile</Text>
  <Text style={styles.body}>Staff mobile workspace starter. Authentication, permissions and camera barcode scanning must be connected before use.</Text>
 </View></SafeAreaView>;
}
const styles=StyleSheet.create({page:{flex:1,backgroundColor:"#f2f5fa",justifyContent:"center",padding:22},card:{backgroundColor:"#fff",padding:24,borderRadius:18},kicker:{color:"#a17b2c",fontWeight:"700",letterSpacing:1},title:{fontSize:28,fontWeight:"800",color:"#102a56",marginTop:10},body:{color:"#607089",lineHeight:23,marginTop:12}});
