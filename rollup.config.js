import terser from '@rollup/plugin-terser';

export default {
  input: 'src/index.js',
  output: [
    {
      file: 'dist/index.js',
      format: 'es',
    },
    {
      file: 'dist/index.cjs',
      format: 'cjs',
      exports: 'named',
    },
    {
      file: 'dist/index.umd.min.js',
      format: 'umd',
      name: 'animateWhenVisible',
      exports: 'named',
      plugins: [terser()],
    },
  ],
};
