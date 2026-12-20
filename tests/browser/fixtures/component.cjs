// The original free t keeps the graph in the z=0 plane. Calling both
// vectors with x also exercises the default 3D extrusion.
const vectors=[
 String.raw`\vec{v}(t)=\left\langle \int_{0}^{t}e^{x^{2}}dx,\log_{t^{3}}{t},\sqrt{t}\right\rangle`,
 String.raw`\vec{r}(t)=\left\langle 3\cos(t),3\sin(t),t/2\right\rangle`
];
const original=String.raw`f(x)=\operatorname{comp}_{\vec{v}(t)}{\vec{r}(t)}`;
module.exports={vectors,original,corrected:original.replaceAll('(t)','(x)')};
module.exports.surface=String.raw`f(x,y)=\operatorname{comp}_{\vec{v}(x)}{\vec{r}(xy)}`;
