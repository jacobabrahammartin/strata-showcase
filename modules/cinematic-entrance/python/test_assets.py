import unittest,math
from compile_assets import panel_mesh,SPEC
class Geometry(unittest.TestCase):
 def test_topology(self):
  m=panel_mesh(SPEC['panel']);t=m['topology'];self.assertEqual(t['boundaryEdges'],0);self.assertEqual(t['euler'],2-2*t['apertures']);self.assertEqual(t['apertures'],35);self.assertGreater(t['volumeM3'],0)
 def test_attributes(self):
  m=panel_mesh(SPEC['panel']);self.assertEqual(len(m['positions']),len(m['normals']));self.assertEqual(len(m['uv'])*3,len(m['positions'])*2);self.assertTrue(all(map(math.isfinite,m['positions']+m['normals']+m['uv'])))
 def test_reproducibility(self):self.assertEqual(panel_mesh(SPEC['panel']),panel_mesh(SPEC['panel']))
if __name__=='__main__':unittest.main()
