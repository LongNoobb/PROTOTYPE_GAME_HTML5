(function(root){
// Every slot is closed: its ends stop at cell centres inside the block. Pin coordinates belong to the floor.
// A slot is a graph over the block's own cells: `cells` are relative cells, `links` join neighbouring cells.
const chain=n=>Array.from({length:n-1},(_,i)=>[i,i+1]);
const SHAPES={
 O:{name:'vuông',cells:[[0,0],[1,0],[1,1],[0,1]],links:[[0,1],[1,2],[2,3],[3,0]]},
 L:{name:'chữ L',cells:[[0,0],[0,1],[0,2],[1,2]],links:chain(4)},
 Z:{name:'chữ Z',cells:[[0,0],[1,0],[1,1],[2,1]],links:chain(4)},
 T:{name:'chữ T',cells:[[0,0],[1,0],[2,0],[1,1]],links:[[0,1],[1,2],[1,3]]}
};
function orient(cells,rot=0,flip=false){
 let c=cells.map(([x,y])=>[flip?-x:x,y]);
 for(let r=0;r<((rot%4)+4)%4;r++)c=c.map(([x,y])=>[-y,x]);
 const mx=Math.min(...c.map(p=>p[0])),my=Math.min(...c.map(p=>p[1]));return c.map(([x,y])=>[x-mx,y-my]);
}
function bounds(cells){return {w:Math.max(...cells.map(p=>p[0]))+1,h:Math.max(...cells.map(p=>p[1]))+1};}
// Straight block (the original kind). Pin given as floor coordinates.
const B=(id,x,y,w,h,px,py)=>{const n=Math.max(w,h),cells=Array.from({length:n},(_,i)=>w>1?[i,0]:[0,i]);
 return {id,x,y,w,h,pin:{x:px,y:py},slot:{shape:'I',axis:w>1?'x':'y',cells,links:chain(n)}};};
// Shaped block: shape key, rotation (quarter turns), flip, origin x/y, pin = index of a slot cell.
const S=(id,shape,rot,flip,x,y,pinAt)=>{const s=SHAPES[shape],cells=orient(s.cells,rot,flip),{w,h}=bounds(cells);
 return {id,x,y,w,h,cells,pin:{x:x+cells[pinAt][0],y:y+cells[pinAt][1]},slot:{shape,cells,links:s.links.map(l=>[...l])}};};
const A=()=>B('A',3,3,1,2,3,3);
// 0.4 "điên rồ": four quick rule lessons, then 19 machine-searched boards (simulated annealing + BFS) where every
// block is needed and blocks must be moved again and again. Shortest routes climb 8 → 22 drags.
const levels=[
 // ——— Khởi động nhanh: bốn màn dạy luật ———
 {name:'Trong rãnh mà thôi',tag:'LÀM QUEN',tip:'Kéo khối xanh lên một ô. Chốt giữ nguyên trên sàn và luôn nằm trong rãnh.',row:4,blocks:[A()]},
 {name:'Dời ngang trước',tag:'LÀM QUEN',tip:'Trượt khối vàng sang phải trong rãnh để khối xanh có chỗ đi lên.',row:4,blocks:[A(),B('B',3,2,2,1,4,2)]},
 {name:'Vòng quanh chốt',tag:'RÃNH VUÔNG',tip:'Rãnh vuông là một vòng kín quanh chốt. Lối lên bị tường chặn: kéo khối xanh sang phải rồi vòng lên.',row:4,walls:[[3,2]],blocks:[S('A','O',0,false,3,3,1)]},
 {name:'Rẽ ở góc chữ L',tag:'RÃNH CHỮ L',tip:'Khối vàng phải lùi sang trái một ô rồi mới rẽ lên. Mở khối xanh trước là skater trượt tới chặn mất ô đó.',row:4,blocks:[B('A',2,3,1,2,2,3),S('B','L',2,false,4,2,3)]},
 // ——— Từ đây không còn nương tay ———
 {name:'Cú nhảy vọt',tag:'TĂNG TỐC',tip:'Hết giờ làm quen. Bốn khối L, Z, T chen nhau và có khối phải đi tới ba lần mới xong việc.',row:3,walls:[[5,0]],blocks:[S('A','Z',2,false,3,5,3),S('B','L',2,true,2,2,3),S('C','L',2,true,4,2,0),S('D','T',0,false,1,0,3)]},
 {name:'Ngã ba lắc lư',tag:'TĂNG TỐC',tip:'Hai khối chữ T và hai khối thẳng chặn nhau thành vòng. Dời đi, rồi trả về đúng lúc.',row:3,walls:[[6,1]],blocks:[B('A',5,2,1,2,5,2),S('B','T',2,true,3,0,1),B('C',2,2,1,2,2,2),S('D','T',1,false,5,3,3)]},
 {name:'Hai con rắn Z',tag:'HỖN LOẠN',tip:'Hai khối chữ Z quấn lấy làn trượt, góc dưới có tường. Skater tiến từng nấc: đừng để nó chiếm ô bạn còn cần.',row:4,walls:[[6,5],[5,6]],blocks:[B('A',4,4,1,2,4,5),S('B','Z',3,true,4,2,1),S('C','Z',0,true,1,4,2),B('D',3,6,2,1,3,6),B('E',0,5,1,2,0,5)]},
 {name:'Vòng xoay kép',tag:'HỖN LOẠN',tip:'Hai khối vuông xoay quanh chốt, một khối chữ T đứng canh. Khối thẳng phải lên xuống tới ba lần.',row:3,walls:[[3,5]],blocks:[B('A',2,1,1,3,2,2),S('B','T',0,true,4,2,1),S('C','O',2,true,3,0,3),S('D','O',0,false,3,3,2)]},
 {name:'Làn trượt dưới đáy',tag:'ĐẢO LÀN',tip:'Làn trượt tụt xuống hàng thứ sáu. Năm khối gấp khúc, một nửa số lần kéo phải rẽ qua góc.',row:5,blocks:[S('A','O',2,true,2,4,3),S('B','T',3,false,3,1,1),S('C','Z',1,true,4,0,0),S('D','Z',1,false,5,3,2),S('E','L',0,false,0,1,2)]},
 {name:'Làn trượt gần nóc',tag:'ĐẢO LÀN',tip:'Làn trượt chạy ở hàng thứ ba, sát mép trên. Ba khối vuông thay nhau nhường chỗ cho một khối Z và một khối T.',row:2,walls:[[5,0]],blocks:[S('A','Z',3,false,2,1,0),S('B','T',2,false,3,5,3),S('C','O',1,true,4,3,1),S('D','O',3,false,2,4,0),S('E','O',0,true,4,1,1)]},
 {name:'Mê cung gấp khúc',tag:'ĐIÊN RỒ',tip:'Bảy lần rẽ góc trong lời giải ngắn nhất. Các khối Z, T, vuông phải vòng qua góc để nhường nhau.',row:2,walls:[[1,6],[3,1]],blocks:[B('A',2,2,1,2,2,3),S('B','O',0,true,2,5,1),S('C','Z',0,true,4,4,3),S('D','T',2,true,4,2,1),S('E','Z',2,true,3,1,3)]},
 {name:'Sáu khối giành chỗ',tag:'ĐIÊN RỒ',tip:'Sáu khối, ba khối vuông, một khối L. Có khối phải nhường đi rồi quay về chỗ cũ để khối khác lọt qua.',row:4,walls:[[4,6]],blocks:[S('A','T',1,false,1,2,1),S('B','O',0,true,4,1,1),B('C',3,1,1,3,3,2),S('D','L',2,false,5,3,2),S('E','O',2,true,4,4,1),S('F','O',3,false,0,1,2)]},
 {name:'Ba ngã ba',tag:'ĐIÊN RỒ',tip:'Ba khối chữ T và ba khối thẳng dài. Khối thẳng bên trái sẽ phải đổi hướng giữa chừng.',row:3,walls:[[0,0]],blocks:[S('A','T',3,false,4,1,1),B('B',5,3,1,3,5,4),B('C',2,2,1,3,2,4),S('D','T',0,true,2,0,3),S('E','T',2,false,3,5,2),B('F',6,2,1,3,6,4)]},
 {name:'Bảy khối liên hoàn',tag:'ÁC MỘNG',tip:'Bảy khối khóa chặt nhau. Khối vuông trên cùng phải đi tới ba lần, các khối chữ Z và T thay phiên nhường đường.',row:4,blocks:[S('A','O',1,false,2,3,3),S('B','Z',2,false,3,0,1),B('C',5,2,1,3,5,3),S('D','T',2,false,3,4,0),S('E','O',0,true,1,0,3),B('F',2,6,3,1,2,6),B('G',6,2,1,3,6,2)]},
 {name:'Chín khối chen chúc',tag:'ÁC MỘNG',tip:'Chín khối trên bàn bảy ô. Không còn chỗ thừa: mỗi ô trống phải được mượn rồi trả lại.',row:4,blocks:[S('A','O',2,true,4,2,1),S('B','T',2,false,1,4,0),S('C','Z',2,true,4,0,1),S('D','Z',1,true,2,2,3),S('E','O',3,true,2,0,2),S('F','Z',0,false,4,4,2),B('G',6,1,1,3,6,3),B('H',1,6,2,1,1,6),B('I',0,5,1,2,0,5)]},
 {name:'Rừng chữ L',tag:'ÁC MỘNG',tip:'Ba khối chữ L, một khối Z và một khối vuông. Có khối L phải trượt hai nấc rồi về lại.',row:3,walls:[[1,0]],blocks:[S('A','L',1,false,4,0,1),S('B','Z',1,false,4,1,1),S('C','L',2,true,2,1,1),S('D','L',0,false,3,3,3),S('E','O',0,true,5,3,3),B('F',3,6,2,1,3,6),B('G',1,6,2,1,1,6),B('H',0,5,1,2,0,5)]},
 {name:'Kẹp giữa hai tường',tag:'ÁC MỘNG',tip:'Hai bức tường ép mép trái, ba khối Z bậc thang đan vào ba khối vuông. Có một khối chỉ là mồi nhử.',row:3,walls:[[0,1],[0,4]],blocks:[S('A','Z',3,true,5,0,3),S('B','Z',2,true,2,0,3),S('C','O',3,true,4,5,0),S('D','Z',3,true,2,2,0),S('E','O',2,true,5,3,0),S('F','O',0,true,2,5,1),B('G',1,0,2,1,2,0),B('H',0,6,2,1,0,6)]},
 {name:'Bàn cờ chữ T',tag:'ÁC MỘNG',tip:'Ba khối chữ T xếp tầng. Khối T bên trái phải lên rồi xuống, hai khối vuông xoay vòng nhường chỗ.',row:4,blocks:[B('A',5,3,1,2,5,3),S('B','T',0,true,3,2,1),S('C','T',0,false,3,0,0),S('D','T',1,true,1,2,2),S('E','O',0,false,3,4,2),S('F','L',1,true,2,5,1),S('G','O',3,false,1,0,0),B('H',6,3,1,2,6,3)]},
 {name:'Mười chín nhát kéo',tag:'ĐỊA NGỤC',tip:'Tám khối, ba lần rẽ góc, gần như khối nào cũng phải đi nhiều lần. Kiên nhẫn: đường thoát dài 19 thao tác.',row:3,walls:[[0,0]],blocks:[S('A','T',3,true,1,0,2),B('B',2,3,1,2,2,4),S('C','O',2,true,3,2,3),S('D','Z',1,false,2,4,1),S('E','O',2,false,5,2,2),S('F','Z',3,false,4,4,3),B('G',6,4,1,2,6,5),B('H',5,6,2,1,5,6)]},
 {name:'Nút thắt trong sân',tag:'ĐỊA NGỤC',tip:'Chín khối: hai chữ T ở đầu sân, một chữ L chắn ngang làn. Phải mở cả hai đầu bàn rồi khép lại.',row:4,walls:[[1,0]],blocks:[S('A','O',2,false,4,3,3),S('B','O',0,true,2,3,1),B('C',5,1,1,2,5,1),S('D','T',2,true,1,0,1),S('E','L',3,false,4,4,0),S('F','T',0,true,3,0,2),B('G',0,5,1,2,0,5),B('H',1,6,2,1,1,6),B('I',6,1,1,2,6,1)]},
 {name:'Vũ điệu chữ L',tag:'ĐỊA NGỤC',tip:'Bốn khối chữ L xoay quanh một khối vuông. Khối L ở cuối làn sẽ phải nhảy tới bốn lần.',row:3,blocks:[S('A','L',0,true,5,3,3),S('B','L',2,true,4,1,1),S('C','T',2,false,2,5,1),S('D','T',0,false,2,0,3),S('E','O',2,true,2,3,0),S('F','L',2,true,0,4,2),B('G',0,1,1,2,0,1),S('H','L',0,true,5,0,1)]},
 {name:'Tầng hầm tối',tag:'ĐỊA NGỤC',tip:'Làn trượt lại tụt xuống thấp. Chín khối dồn từ trên xuống: mở dãy phía trên trước khi chạm vào làn.',row:5,walls:[[1,0]],blocks:[B('A',2,4,1,2,2,4),S('B','Z',3,false,4,4,3),S('C','L',2,false,4,1,3),B('D',3,2,2,1,3,2),S('E','Z',2,false,1,2,3),B('F',2,1,2,1,2,1),B('G',0,2,1,2,0,3),B('H',6,1,1,2,6,1),B('I',3,4,1,2,3,4)]},
 {name:'Kẹt lối toàn tập',tag:'TRÙM CUỐI',tip:'Mười khối, bốn khối vuông, hai bức tường. Lời giải ngắn nhất dài 22 thao tác và lặp lại cả một chuỗi hai lần.',row:4,walls:[[0,0],[3,0]],blocks:[B('A',2,2,3,1,3,2),S('B','O',0,false,5,3,0),B('C',2,3,1,2,2,3),B('D',6,1,1,2,6,1),B('E',5,0,2,1,5,0),B('F',4,0,1,2,4,1),S('G','O',0,true,3,4,3),B('H',3,6,2,1,3,6),S('I','O',3,false,0,1,2),S('J','O',2,true,1,5,3)]}
].map(l=>({w:7,h:7,walls:[],...l}));
root.BoltLevels=levels;root.BoltShapes={SHAPES,orient,bounds,B,S};
if(typeof module!=='undefined'){module.exports=levels;module.exports.shapes=root.BoltShapes;}
})(typeof globalThis!=='undefined'?globalThis:this);
