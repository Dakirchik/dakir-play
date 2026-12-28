function qr(value){
  // jsQR has trouble decoding versions 21 and 23. Use 24 for long WebRTC messages.
  const version=value.length>858 && value.length<=1171?24:0
  const symbol=qrcode(version,'L')
  symbol.addData(value,'Byte')
  symbol.make()
  return symbol.createSvgTag({cellSize:4,margin:16,scalable:true})
}


